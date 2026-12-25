import {
  extractHistoryLow,
  extractLatestBestPrice,
  isValidItadUuid,
  reduceHistoryPoints,
} from '../src/lib/priceHistory.js'
import { createBoundedTtlMap, createIpRateLimiter } from '../src/lib/boundedMap.js'

const ITAD_BASE_URL = 'https://api.isthereanydeal.com'
const DEFAULT_COUNTRY = 'IN'
const USER_AGENT = 'WishRadar/1.0 (free portfolio project)'

const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const NO_HISTORY_TTL_MS = 60 * 60 * 1000
const IP_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000
const IP_RATE_LIMIT_MAX = 30
// Shared key budget is 1000 req / 5 min (200 req/min) across snapshots, alerts, search, and prices.
// 30 upstream calls/min (15 uncached lookups/min) caps this endpoint at 15% of average budget.
const GLOBAL_UPSTREAM_LIMIT_PER_MIN = 30
const GLOBAL_WINDOW_MS = 60 * 1000
const CIRCUIT_BREAKER_MS = 60 * 1000
const UPSTREAM_TIMEOUT_MS = 10 * 1000

function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim()
  }
  return req.socket?.remoteAddress || 'unknown'
}

function sendJson(res, status, cacheControl, body) {
  res.setHeader('Cache-Control', cacheControl)
  return res.status(status).json(body)
}

export function createItadHistoryHandler({
  fetchImpl = fetch,
  nowFn = () => Date.now(),
  getApiKey = () => process.env.ITAD_API_KEY,
} = {}) {
  const responseCache = createBoundedTtlMap({
    maxEntries: 500,
    getTtlMs: (entry) => (entry.hasHistory ? CACHE_TTL_MS : NO_HISTORY_TTL_MS),
  })
  const ipRateLimiter = createIpRateLimiter({
    windowMs: IP_RATE_LIMIT_WINDOW_MS,
    maxRequests: IP_RATE_LIMIT_MAX,
    maxEntries: 1000,
  })
  let globalWindowStart = 0
  let globalUpstreamCalls = 0
  let breakerUntil = 0

  function isIpRateLimited(ip, now) {
    return ipRateLimiter.isRateLimited(ip, now)
  }

  function consumeGlobalBudget(callsNeeded, now) {
    if (!globalWindowStart || now - globalWindowStart >= GLOBAL_WINDOW_MS) {
      globalWindowStart = now
      globalUpstreamCalls = 0
    }
    if (globalUpstreamCalls + callsNeeded > GLOBAL_UPSTREAM_LIMIT_PER_MIN) {
      return false
    }
    globalUpstreamCalls += callsNeeded
    return true
  }

  async function callItad(path, { method = 'GET', body = undefined, apiKey }) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)
    try {
      const headers = {
        'User-Agent': USER_AGENT,
        'ITAD-API-Key': apiKey,
        Accept: 'application/json',
      }
      if (body !== undefined) headers['Content-Type'] = 'application/json'

      const response = await fetchImpl(`${ITAD_BASE_URL}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      })
      clearTimeout(timer)

      if (response.status === 429 || response.status >= 500) {
        const err = new Error('Upstream temporarily unavailable')
        err.tripBreaker = true
        throw err
      }
      if (!response.ok) {
        throw new Error('Upstream request rejected')
      }
      return await response.json()
    } catch (err) {
      clearTimeout(timer)
      throw err
    }
  }

  return async function handler(req, res) {
    if (req.method !== 'GET') {
      return sendJson(res, 405, 'no-store', { error: 'Method not allowed' })
    }

    const rawId = typeof req.query?.id === 'string' ? req.query.id.trim() : ''
    if (!isValidItadUuid(rawId)) {
      return sendJson(res, 400, 'no-store', { error: 'Invalid game id' })
    }
    const itadId = rawId.toLowerCase()

    const apiKey = getApiKey()
    if (!apiKey || !String(apiKey).trim()) {
      return sendJson(res, 503, 'no-store', { error: 'Price history service is not configured.' })
    }
    const cleanKey = String(apiKey).trim()

    const now = nowFn()
    const ip = getClientIp(req)
    if (isIpRateLimited(ip, now)) {
      return sendJson(res, 429, 'no-store', {
        error: 'Too many price history requests. Please try again shortly.',
      })
    }

    const cached = responseCache.get(itadId, now)
    if (cached) {
      const cacheHeader = cached.hasHistory
        ? 'public, s-maxage=21600, stale-while-revalidate=43200'
        : 'public, s-maxage=3600, stale-while-revalidate=7200'
      return sendJson(res, 200, cacheHeader, cached.payload)
    }

    if (now < breakerUntil) {
      return sendJson(res, 503, 'no-store', {
        error: 'Price history is temporarily busy. Please try again in a minute.',
      })
    }

    if (!consumeGlobalBudget(2, now)) {
      return sendJson(res, 503, 'no-store', {
        error: 'Price history is temporarily busy. Please try again in a minute.',
      })
    }

    const sinceIso = new Date(now - 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .replace(/\.\d{3}Z$/, 'Z')
    const historyParams = new URLSearchParams({
      id: itadId,
      country: DEFAULT_COUNTRY,
      since: sinceIso,
    })
    const lowParams = new URLSearchParams({
      country: DEFAULT_COUNTRY,
    })

    try {
      const [historyEntries, historyLowRes] = await Promise.all([
        callItad(`/games/history/v2?${historyParams.toString()}`, {
          method: 'GET',
          apiKey: cleanKey,
        }),
        callItad(`/games/historylow/v1?${lowParams.toString()}`, {
          method: 'POST',
          body: [itadId],
          apiKey: cleanKey,
        }),
      ])

      const points = reduceHistoryPoints(historyEntries, { maxPoints: 60 })
      const historyLow = extractHistoryLow(historyLowRes, historyEntries)
      const latestBestPrice = extractLatestBestPrice(historyEntries)
      const hasHistory = points.length > 0 || historyLow !== null

      const payload = {
        itadId,
        currency: 'INR',
        historyLow,
        latestBestPrice,
        points,
      }

      responseCache.set(itadId, { time: now, hasHistory, payload }, now)
      const cacheHeader = hasHistory
        ? 'public, s-maxage=21600, stale-while-revalidate=43200'
        : 'public, s-maxage=3600, stale-while-revalidate=7200'

      return sendJson(res, 200, cacheHeader, payload)
    } catch (err) {
      if (err?.tripBreaker) {
        breakerUntil = now + CIRCUIT_BREAKER_MS
      }
      return sendJson(res, 503, 'no-store', {
        error: 'Could not load price history right now.',
      })
    }
  }
}

export default createItadHistoryHandler()
