const RAWG_API_BASE = 'https://api.rawg.io/api'
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000
const RATE_LIMIT_MAX = 60
const MAX_REQUEST_BODY_BYTES = 4096
const MAX_QUERY_VALUE_LENGTH = 120
const ALLOWED_GAME_PARAMS = new Set([
  'dates',
  'exclude_additions',
  'ordering',
  'page',
  'page_size',
  'platforms',
  'search',
  'search_precise',
])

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

function parseGameParams(rawParams) {
  if (!rawParams || typeof rawParams !== 'object' || Array.isArray(rawParams)) return null

  const params = new URLSearchParams()
  for (const [key, rawValue] of Object.entries(rawParams)) {
    if (!ALLOWED_GAME_PARAMS.has(key)) return null
    const value = String(rawValue).trim()
    if (!value || value.length > MAX_QUERY_VALUE_LENGTH) return null

    if (key === 'page_size' && (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 25)) {
      return null
    }
    if (key === 'page' && (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 100)) {
      return null
    }
    if (key === 'platforms' && !/^\d+(,\d+)*$/.test(value)) return null
    if (key === 'dates' && !/^\d{4}-\d{2}-\d{2},\d{4}-\d{2}-\d{2}$/.test(value)) return null
    if (['exclude_additions', 'search_precise'].includes(key) && !['true', 'false'].includes(value)) {
      return null
    }
    if (key === 'ordering' && !/^-?[a-z_]+$/.test(value)) return null

    params.set(key, value)
  }

  return params
}

export function createRawgHandler({
  fetchImpl = fetch,
  getApiKey = () => process.env.RAWG_API_KEY || process.env.VITE_RAWG_API_KEY,
  nowFn = () => Date.now(),
} = {}) {
  const ipRateLimits = new Map()

  return async function rawgHandler(req, res) {
    if (req.method !== 'POST') {
      return sendJson(res, 405, 'no-store', { error: 'Method not allowed' })
    }

    const apiKey = String(getApiKey() || '').trim()
    if (!apiKey) {
      return sendJson(res, 503, 'no-store', { error: 'Game discovery is temporarily unavailable.' })
    }

    const now = nowFn()
    const ip = getClientIp(req)
    const limit = ipRateLimits.get(ip)
    if (!limit || now - limit.windowStartedAt >= RATE_LIMIT_WINDOW_MS) {
      ipRateLimits.set(ip, { windowStartedAt: now, count: 1 })
    } else {
      limit.count += 1
      if (limit.count > RATE_LIMIT_MAX) {
        return sendJson(res, 429, 'no-store', { error: 'Too many game lookup requests. Please try again later.' })
      }
    }

    let body = req.body
    const rawBody = typeof body === 'string' ? body : JSON.stringify(body ?? null)
    if (Buffer.byteLength(rawBody || '', 'utf8') > MAX_REQUEST_BODY_BYTES) {
      return sendJson(res, 413, 'no-store', { error: 'Request is too large.' })
    }

    if (typeof body === 'string') {
      try {
        body = JSON.parse(body)
      } catch {
        return sendJson(res, 400, 'no-store', { error: 'Invalid request body.' })
      }
    }

    let endpoint
    if (body?.resource === 'games') {
      const params = parseGameParams(body.params)
      if (!params) return sendJson(res, 400, 'no-store', { error: 'Invalid game lookup parameters.' })
      endpoint = `${RAWG_API_BASE}/games?${params.toString()}`
    } else if (body?.resource === 'game-stores') {
      const rawGameId = body.gameId ?? body.params?.gameId
      const gameIdStr =
        typeof rawGameId === 'number'
          ? Number.isSafeInteger(rawGameId) && rawGameId > 0
            ? String(rawGameId)
            : ''
          : typeof rawGameId === 'string'
            ? rawGameId.trim()
            : ''
      if (!/^[1-9]\d{0,11}$/.test(gameIdStr)) {
        return sendJson(res, 400, 'no-store', { error: 'Invalid game lookup request.' })
      }
      endpoint = `${RAWG_API_BASE}/games/${gameIdStr}/stores`
    } else {
      return sendJson(res, 400, 'no-store', { error: 'Invalid game lookup request.' })
    }

    const url = new URL(endpoint)
    url.searchParams.set('key', apiKey)

    try {
      const upstream = await fetchImpl(url, { signal: AbortSignal.timeout(8000) })
      if (!upstream.ok) {
        console.error('[rawg] upstream request failed:', upstream.status)
        return sendJson(res, upstream.status === 429 ? 429 : 502, 'no-store', {
          error: 'Game discovery is temporarily unavailable.',
        })
      }

      const data = await upstream.json()
      return sendJson(res, 200, 'public, s-maxage=3600, stale-while-revalidate=86400', data)
    } catch (err) {
      console.error('[rawg] upstream request error:', err?.message || 'unknown error')
      return sendJson(res, 502, 'no-store', { error: 'Game discovery is temporarily unavailable.' })
    }
  }
}

export default createRawgHandler()
