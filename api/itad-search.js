import {
  createItadClient,
  DEFAULT_COUNTRY,
  fetchPrices,
} from '../scripts/lib/itad.mjs'
import { mapItadSearchResult } from '../src/lib/itadSearch.js'

const CACHE_TTL_MS = 30 * 60 * 1000
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000
const RATE_LIMIT_MAX = 40
const DEFAULT_LIMIT = 20
const MAX_LIMIT = 25

function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim()
  }
  return req.socket?.remoteAddress || 'unknown'
}

function sendJson(res, status, cacheControl, body) {
  if (typeof res?.setHeader === 'function') {
    res.setHeader('Cache-Control', cacheControl)
  }
  return res.status(status).json(body)
}

export function createItadSearchHandler({
  nowFn = () => Date.now(),
  getApiKey = () => process.env.ITAD_API_KEY,
  createClientImpl = createItadClient,
  fetchPricesImpl = fetchPrices,
} = {}) {
  const responseCache = new Map()
  const ipRateLimits = new Map()

  function isRateLimited(ip, now) {
    const entry = ipRateLimits.get(ip)
    if (!entry || now - entry.start > RATE_LIMIT_WINDOW_MS) {
      ipRateLimits.set(ip, { start: now, count: 1 })
      return false
    }
    entry.count++
    return entry.count > RATE_LIMIT_MAX
  }

  return async function handler(req, res) {
    if (req.method !== 'GET' && req.method !== 'POST') {
      return sendJson(res, 405, 'no-store', { error: 'Method not allowed' })
    }

    const apiKey = getApiKey()
    if (!apiKey || !String(apiKey).trim()) {
      return sendJson(res, 503, 'no-store', {
        error: 'ITAD_API_KEY is not configured on the server.',
      })
    }

    const now = nowFn()
    const ip = getClientIp(req)
    if (isRateLimited(ip, now)) {
      return sendJson(res, 429, 'no-store', {
        error: 'Too many search requests. Please try again in a few minutes.',
      })
    }

    let body = req.body
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body)
      } catch {
        return sendJson(res, 400, 'no-store', { error: 'Invalid JSON body' })
      }
    }

  const rawQuery = String(
    body?.query ?? body?.title ?? body?.q ?? req.query?.q ?? req.query?.title ?? ''
  ).trim()

  const rawLimit = Number(body?.limit ?? req.query?.limit ?? DEFAULT_LIMIT)
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.round(rawLimit), 1), MAX_LIMIT)
    : DEFAULT_LIMIT

    if (rawQuery.length < 2) {
      return sendJson(res, 200, 'public, s-maxage=300, stale-while-revalidate=600', {
        query: rawQuery,
        results: [],
        cachedAt: new Date(now).toISOString(),
      })
    }

    const cacheKey = `${rawQuery.toLowerCase()}__${limit}`
    const cached = responseCache.get(cacheKey)
    if (cached && now - cached.time < CACHE_TTL_MS) {
      return sendJson(res, 200, 'public, s-maxage=300, stale-while-revalidate=600', {
        query: rawQuery,
        results: cached.results,
        cachedAt: new Date(cached.time).toISOString(),
        cached: true,
      })
    }

    try {
      const client = createClientImpl({ apiKey: String(apiKey).trim(), maxRequests: 10, delayMs: 50 })

    // 1. Search ITAD by title (1 request)
    const rawItems = await client.searchGames(rawQuery, limit)
    const validItems = Array.isArray(rawItems)
      ? rawItems.filter((item) => item && item.id && item.title).slice(0, limit)
      : []

      if (validItems.length === 0) {
        responseCache.set(cacheKey, { time: now, results: [] })
        return sendJson(res, 200, 'public, s-maxage=300, stale-while-revalidate=600', {
          query: rawQuery,
          results: [],
          cachedAt: new Date(now).toISOString(),
        })
      }

      const ids = validItems.map((item) => item.id)

      // 2. Fetch all-store India prices & Steam AppIDs in parallel (2 batched requests)
      const [pricesRes, steamMapRes] = await Promise.allSettled([
        fetchPricesImpl(client, ids, null, DEFAULT_COUNTRY),
        client.lookupShopGameIds(ids, 61),
      ])

    const priceEntries = pricesRes.status === 'fulfilled' && Array.isArray(pricesRes.value)
      ? pricesRes.value
      : []
    const steamMap = steamMapRes.status === 'fulfilled' && steamMapRes.value && typeof steamMapRes.value === 'object'
      ? steamMapRes.value
      : {}

    const priceById = new Map(priceEntries.map((entry) => [entry.id, entry]))

    const results = validItems
      .map((item) => mapItadSearchResult(item, priceById.get(item.id) || null, steamMap[item.id] || null))
      .filter(Boolean)

    responseCache.set(cacheKey, { time: now, results })

      return sendJson(res, 200, 'public, s-maxage=300, stale-while-revalidate=600', {
        query: rawQuery,
        results,
        cachedAt: new Date(now).toISOString(),
        requestsUsed: client.getRequestsUsed(),
      })
    } catch (error) {
      console.error('[itad-search] upstream search failed:', error?.message || 'unknown error')
      return sendJson(res, 502, 'no-store', {
        error: 'Upstream service unavailable.',
      })
    }
  }
}

export default createItadSearchHandler()
