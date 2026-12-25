import {
  createItadClient,
  DEFAULT_COUNTRY,
  fetchPrices,
} from '../scripts/lib/itad.mjs'
import { mapItadSearchResult } from '../src/lib/itadSearch.js'
import {
  compactSearchText,
  compareSearchCandidates,
  getSearchMatchRank,
  matchesSearchText,
  normalizeSearchText,
} from '../src/lib/searchNormalize.js'
import {
  isAddonOrDlcTitle,
  shouldExcludeSearchCandidate,
} from '../src/lib/titleMatch.js'

const ITAD_QUERY_ALIASES = {
  gta: 'grand theft auto',
  'gta 5': 'grand theft auto v',
  'gta v': 'grand theft auto v',
  'gta 6': 'grand theft auto vi',
  'gta vi': 'grand theft auto vi',
  rdr2: 'red dead redemption 2',
  'rdr 2': 'red dead redemption 2',
  bg3: "baldur's gate 3",
  'ea fc': 'ea sports fc',
  eafc: 'ea sports fc',
  re4: 'resident evil 4',
}
import { createBoundedTtlMap, createIpRateLimiter } from '../src/lib/boundedMap.js'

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
  const responseCache = createBoundedTtlMap({
    maxEntries: 500,
    getTtlMs: () => CACHE_TTL_MS,
  })
  const ipRateLimiter = createIpRateLimiter({
    windowMs: RATE_LIMIT_WINDOW_MS,
    maxRequests: RATE_LIMIT_MAX,
    maxEntries: 1000,
  })

  function isRateLimited(ip, now) {
    return ipRateLimiter.isRateLimited(ip, now)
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

    const normQuery = normalizeSearchText(rawQuery)
    const compactQuery = compactSearchText(rawQuery)
    if (normQuery.length < 2 && compactQuery.length < 2) {
      return sendJson(res, 200, 'public, s-maxage=300, stale-while-revalidate=600', {
        query: rawQuery,
        results: [],
        cachedAt: new Date(now).toISOString(),
      })
    }

    const expandedQuery = ITAD_QUERY_ALIASES[normQuery] || ''
    const searchQuery = expandedQuery || normQuery || rawQuery
    const cacheKey = `${searchQuery}__${limit}`
    const cached = responseCache.get(cacheKey, now)
    if (cached) {
      return sendJson(res, 200, 'public, s-maxage=300, stale-while-revalidate=600', {
        query: rawQuery,
        results: cached.results,
        cachedAt: new Date(cached.time).toISOString(),
        cached: true,
      })
    }

    try {
      const client = createClientImpl({ apiKey: String(apiKey).trim(), maxRequests: 10, delayMs: 50 })

      // 1. Search ITAD by alias-expanded / normalized title, with compact-token fallback
      const primaryItems = await client.searchGames(searchQuery, limit)
      let validItems = Array.isArray(primaryItems)
        ? primaryItems.filter((item) => item && item.id && item.title)
        : []

      const hasMatchingItem = validItems.some((item) => matchesSearchText(item.title, searchQuery))
      if (!hasMatchingItem && compactQuery.length >= 5) {
        const fallbackQuery = compactQuery.slice(0, 5)
        const fallbackRaw = await client.searchGames(fallbackQuery, MAX_LIMIT)
        const fallbackMatched = (Array.isArray(fallbackRaw) ? fallbackRaw : []).filter(
          (item) => item && item.id && item.title && matchesSearchText(item.title, searchQuery)
        )
        if (fallbackMatched.length > 0) {
          const seenIds = new Set()
          validItems = [...fallbackMatched, ...validItems].filter((item) => {
            if (seenIds.has(item.id)) return false
            seenIds.add(item.id)
            return true
          })
        }
      }

      const queryWantsDlc = isAddonOrDlcTitle(searchQuery)
      validItems = validItems
        .filter((item) => !shouldExcludeSearchCandidate(item, searchQuery))
        .sort((a, b) => {
          const rankDiff =
            getSearchMatchRank(a.title, searchQuery) - getSearchMatchRank(b.title, searchQuery)
          if (rankDiff !== 0) return rankDiff
          if (!queryWantsDlc) {
            const aDlc = String(a.type || '').toLowerCase() === 'dlc' || isAddonOrDlcTitle(a.title)
            const bDlc = String(b.type || '').toLowerCase() === 'dlc' || isAddonOrDlcTitle(b.title)
            if (aDlc !== bDlc) return aDlc ? 1 : -1
          }
          return 0
        })
        .slice(0, limit)

      if (validItems.length === 0) {
        responseCache.set(cacheKey, { time: now, results: [] }, now)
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
      .sort((a, b) =>
        compareSearchCandidates(a, b, searchQuery, {
          getTitle: (x) => x.title,
          getHasPrice: (x) => x.bestPrice != null && Number.isFinite(Number(x.bestPrice.price)),
          getIsDlc: (x) => String(x.type || '').toLowerCase() === 'dlc' || isAddonOrDlcTitle(x.title),
        })
      )

    responseCache.set(cacheKey, { time: now, results }, now)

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
