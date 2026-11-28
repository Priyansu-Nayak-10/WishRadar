import { collectNewsSnapshot } from '../scripts/lib/news.mjs'

const CACHE_CONTROL_HEADER = 'public, s-maxage=300, stale-while-revalidate=600'
const MIN_REFRESH_INTERVAL_MS = 60 * 1000
const PER_FEED_TIMEOUT_MS = 3500
const TOTAL_BUDGET_MS = 6000
const MIN_SUCCEEDED_FEEDS = 3

const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000
const RATE_LIMIT_MAX = 30

const ipRateLimits = new Map()

function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim()
  }
  return req.socket?.remoteAddress || 'unknown'
}

function isRateLimited(ip, now = Date.now()) {
  const entry = ipRateLimits.get(ip)
  if (!entry || now - entry.start > RATE_LIMIT_WINDOW_MS) {
    ipRateLimits.set(ip, { start: now, count: 1 })
    return false
  }
  entry.count++
  return entry.count > RATE_LIMIT_MAX
}

export function createNewsHandler({
  collectFn = collectNewsSnapshot,
  fetchImpl = fetch,
  nowFn = () => Date.now(),
  minRefreshIntervalMs = MIN_REFRESH_INTERVAL_MS,
  totalBudgetMs = TOTAL_BUDGET_MS,
  perFeedTimeoutMs = PER_FEED_TIMEOUT_MS,
} = {}) {
  let cached = null

  return async function newsHandler(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(405).json({ error: 'Method not allowed' })
    }

    const now = nowFn()
    const ip = getClientIp(req)
    if (isRateLimited(ip, now)) {
      return res.status(429).json({
        error: 'Too many news refresh requests. Please try again shortly.',
      })
    }

    res.setHeader('Cache-Control', CACHE_CONTROL_HEADER)

    const activeCache = cached
    if (activeCache && now - activeCache.refreshedAt < minRefreshIntervalMs) {
      return res.status(200).json(activeCache.payload)
    }

    const budgetController = new AbortController()
    const budgetTimer = setTimeout(() => budgetController.abort(), totalBudgetMs)

    const budgetedFetch = (url, options = {}) => {
      const outerSignal = budgetController.signal
      const innerSignal = options.signal
      const signal =
        innerSignal && typeof AbortSignal.any === 'function'
          ? AbortSignal.any([innerSignal, outerSignal])
          : outerSignal
      return fetchImpl(url, { ...options, signal })
    }

    try {
      const snapshot = await collectFn({
        now,
        timeoutMs: perFeedTimeoutMs,
        fetchImpl: budgetedFetch,
      })
      clearTimeout(budgetTimer)

      const okSources = Array.isArray(snapshot?.sources) ? snapshot.sources : []
      const failedSources = Array.isArray(snapshot?.failedSources) ? snapshot.failedSources : []
      const items = Array.isArray(snapshot?.articles) ? snapshot.articles : []

      if (okSources.length < MIN_SUCCEEDED_FEEDS || items.length === 0) {
        if (activeCache) {
          return res.status(200).json(activeCache.payload)
        }
        return res.status(502).json({
          error: 'Insufficient live news sources available',
          sources: { ok: okSources, failed: failedSources },
        })
      }

      const payload = {
        generatedAt: snapshot.generatedAt || new Date(now).toISOString(),
        items,
        sources: {
          ok: okSources,
          failed: failedSources,
        },
      }

      cached = { payload, refreshedAt: now }
      return res.status(200).json(payload)
    } catch (error) {
      clearTimeout(budgetTimer)
      if (activeCache) {
        return res.status(200).json(activeCache.payload)
      }
      return res.status(502).json({
        error: error?.message || 'Failed to fetch live news',
        sources: { ok: [], failed: [] },
      })
    }
  }
}

export default createNewsHandler()
