import {
  bestDeal,
  createItadClient,
  extractSteamAppId,
  fetchPrices,
  resolveItadId,
} from '../scripts/lib/itad.mjs'
import { buildStorePriceList } from '../src/lib/itadSearch.js'
import { createBoundedTtlMap, createIpRateLimiter } from '../src/lib/boundedMap.js'

// Note for Netlify Functions:
// Replace `export default async function handler(req, res)` with
// `export async function handler(event)` parsing `JSON.parse(event.body || '{}')`
// and returning `{ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(...) }`.

const CACHE_TTL_MS = 30 * 60 * 1000
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000
const RATE_LIMIT_MAX = 30
const MAX_ITEMS_PER_REQUEST = 25
// Shared key budget is 1000 req / 5 min (200 req/min); 30 upstream calls/min caps this endpoint at 15%.
const GLOBAL_UPSTREAM_LIMIT_PER_MIN = 30
const GLOBAL_WINDOW_MS = 60 * 1000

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

export function createItadPricesHandler({
  nowFn = () => Date.now(),
  getApiKey = () => process.env.ITAD_API_KEY,
  createClientImpl = createItadClient,
  fetchPricesImpl = fetchPrices,
  resolveItadIdImpl = resolveItadId,
} = {}) {
  const responseCache = createBoundedTtlMap({
    maxEntries: 500,
    getTtlMs: () => CACHE_TTL_MS,
  })
  const ipRateLimiter = createIpRateLimiter({
    windowMs: RATE_LIMIT_WINDOW_MS,
    maxRequests: RATE_LIMIT_MAX,
    maxEntries: 1000,
  })
  let globalWindowStart = 0
  let globalUpstreamCalls = 0

  function isRateLimited(ip, now) {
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

  return async function handler(req, res) {
    if (req.method !== 'POST' && req.method !== 'GET') {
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
        error: 'Too many price lookup requests. Please try again in a few minutes.',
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

  const rawIds = Array.isArray(body?.ids)
    ? body.ids
    : typeof req.query?.ids === 'string'
      ? req.query.ids.split(',').filter(Boolean)
      : []

  const rawTitles = Array.isArray(body?.titles)
    ? body.titles
    : typeof req.query?.titles === 'string'
      ? req.query.titles.split(',').filter(Boolean)
      : []

  const items = [
    ...rawIds.map((id) => ({ id: String(id).trim(), title: null })),
    ...rawTitles.map((t) =>
      typeof t === 'string'
        ? { id: null, title: t.trim(), steamAppId: null }
        : {
            id: t?.itadId || null,
            title: String(t?.title || '').trim(),
            steamAppId: t?.steamAppId || null,
          }
    ),
  ]
    .filter((item) => item.id || item.title)
    .slice(0, MAX_ITEMS_PER_REQUEST)

    if (items.length === 0) {
      return sendJson(res, 200, 'public, s-maxage=300, stale-while-revalidate=600', {
        prices: {},
        cachedAt: new Date(now).toISOString(),
      })
    }

    const results = {}
    const toResolve = []
    const idsToFetch = []

  for (const item of items) {
    const cacheKey = item.id ? `id:${item.id}` : `title:${item.title.toLowerCase()}`
    const cached = responseCache.get(cacheKey, now)
    if (cached) {
      results[item.id || item.title] = cached.value
    } else if (item.id) {
      idsToFetch.push({
        key: item.id,
        itadId: item.id,
        title: item.title || '',
        steamAppId: item.steamAppId || null,
        cacheKey,
      })
    } else {
      toResolve.push({ key: item.title, title: item.title, steamAppId: item.steamAppId, cacheKey })
    }
  }

    if (toResolve.length > 0 || idsToFetch.length > 0) {
      const callsNeeded = toResolve.length + 2
      if (!consumeGlobalBudget(callsNeeded, now)) {
        return sendJson(res, 503, 'no-store', {
          error: 'Live prices are temporarily busy. Please try again in a minute.',
        })
      }
    }

    try {
      const client = createClientImpl({ apiKey: String(apiKey).trim() })

      for (const entry of toResolve) {
        const resolvedId = await resolveItadIdImpl(client, entry.title, entry.steamAppId)
      if (resolvedId) {
        idsToFetch.push({
          key: entry.key,
          itadId: resolvedId,
          title: entry.title,
          steamAppId: entry.steamAppId || null,
          cacheKey: entry.cacheKey,
        })
      } else {
        const unresolvedVal = { itadId: null, deal: null, stores: [], historyLow: null, steamAppId: null }
        responseCache.set(entry.cacheKey, { time: now, value: unresolvedVal }, now)
        results[entry.key] = unresolvedVal
      }
    }

      if (idsToFetch.length > 0) {
        const targetIds = idsToFetch.map((x) => x.itadId)
        const [pricesRes, steamMapRes] = await Promise.allSettled([
          fetchPricesImpl(client, targetIds, null),
          client.lookupShopGameIds(targetIds, 61),
        ])
      const priceEntries = pricesRes.status === 'fulfilled' && Array.isArray(pricesRes.value)
        ? pricesRes.value
        : []
      const steamMap = steamMapRes.status === 'fulfilled' && steamMapRes.value && typeof steamMapRes.value === 'object'
        ? steamMapRes.value
        : {}
      const byId = new Map(priceEntries.map((p) => [p.id, p]))

      for (const reqItem of idsToFetch) {
        const rawEntry = byId.get(reqItem.itadId)
        const resolvedAppId = reqItem.steamAppId || extractSteamAppId(steamMap[reqItem.itadId]) || null
        const normalized = rawEntry ? bestDeal(rawEntry) : null
        const { stores, bestPrice, historyLow } = buildStorePriceList(rawEntry, {
          title: reqItem.title || '',
          steamAppId: resolvedAppId,
        })
        const payload = {
          itadId: reqItem.itadId,
          deal: normalized || (bestPrice ? { ...bestPrice, itadId: reqItem.itadId, historyLow, isLowestEver: historyLow !== null && bestPrice.price <= historyLow } : null),
          stores,
          historyLow,
          steamAppId: resolvedAppId,
        }
        responseCache.set(reqItem.cacheKey, { time: now, value: payload }, now)
        results[reqItem.key] = payload
      }
    }

      return sendJson(res, 200, 'public, s-maxage=300, stale-while-revalidate=600', {
        prices: results,
        cachedAt: new Date(now).toISOString(),
      })
    } catch (error) {
      console.error('[itad-prices] upstream lookup failed:', error?.message || 'unknown error')
      return sendJson(res, 502, 'no-store', {
        error: 'Upstream service unavailable.',
      })
    }
  }
}

export default createItadPricesHandler()
