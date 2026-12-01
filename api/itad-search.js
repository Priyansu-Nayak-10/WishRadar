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

const responseCache = new Map()
const ipRateLimits = new Map()

function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim()
  }
  return req.socket?.remoteAddress || 'unknown'
}

function isRateLimited(ip) {
  const now = Date.now()
  const entry = ipRateLimits.get(ip)
  if (!entry || now - entry.start > RATE_LIMIT_WINDOW_MS) {
    ipRateLimits.set(ip, { start: now, count: 1 })
    return false
  }
  entry.count++
  return entry.count > RATE_LIMIT_MAX
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const apiKey = process.env.ITAD_API_KEY
  if (!apiKey || !apiKey.trim()) {
    return res.status(503).json({
      error: 'ITAD_API_KEY is not configured on the server.',
    })
  }

  const ip = getClientIp(req)
  if (isRateLimited(ip)) {
    return res.status(429).json({
      error: 'Too many search requests. Please try again in a few minutes.',
    })
  }

  let body = req.body
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body)
    } catch {
      return res.status(400).json({ error: 'Invalid JSON body' })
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
    return res.status(200).json({ query: rawQuery, results: [], cachedAt: new Date().toISOString() })
  }

  const cacheKey = `${rawQuery.toLowerCase()}__${limit}`
  const now = Date.now()
  const cached = responseCache.get(cacheKey)
  if (cached && now - cached.time < CACHE_TTL_MS) {
    return res.status(200).json({
      query: rawQuery,
      results: cached.results,
      cachedAt: new Date(cached.time).toISOString(),
      cached: true,
    })
  }

  try {
    const client = createItadClient({ apiKey: apiKey.trim(), maxRequests: 10, delayMs: 50 })

    // 1. Search ITAD by title (1 request)
    const rawItems = await client.searchGames(rawQuery, limit)
    const validItems = Array.isArray(rawItems)
      ? rawItems.filter((item) => item && item.id && item.title).slice(0, limit)
      : []

    if (validItems.length === 0) {
      responseCache.set(cacheKey, { time: now, results: [] })
      return res.status(200).json({
        query: rawQuery,
        results: [],
        cachedAt: new Date(now).toISOString(),
      })
    }

    const ids = validItems.map((item) => item.id)

    // 2. Fetch all-store India prices & Steam AppIDs in parallel (2 batched requests)
    const [pricesRes, steamMapRes] = await Promise.allSettled([
      fetchPrices(client, ids, null, DEFAULT_COUNTRY),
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

    return res.status(200).json({
      query: rawQuery,
      results,
      cachedAt: new Date(now).toISOString(),
      requestsUsed: client.getRequestsUsed(),
    })
  } catch (error) {
    return res.status(502).json({
      error: error?.message || 'Could not search ITAD catalog.',
    })
  }
}
