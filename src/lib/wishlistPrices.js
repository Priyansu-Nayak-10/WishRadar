import { titleKey, isConsoleGame } from './wishlistAlerts.js'

export const WISHLIST_PRICE_BATCH_SIZE = 25
export const WISHLIST_ITAD_ID_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const WISHLIST_ITAD_PRICE_TTL_MS = 30 * 60 * 1000

/**
 * Collects deduplicated PC wishlist games whose cached price is missing or expired.
 */
export function buildNeededWishlistPriceItems(games = [], cache = {}, nowMs = Date.now()) {
  const needed = []
  const seenKeys = new Set()

  for (const g of Array.isArray(games) ? games : []) {
    if (!g?.title || isConsoleGame(g.platform)) continue
    const key = titleKey(g.title)
    if (!key || seenKeys.has(key)) continue
    seenKeys.add(key)

    const entry = cache[key]
    const idFresh = Boolean(entry?.itadId && nowMs - (entry.resolvedAt || 0) < WISHLIST_ITAD_ID_TTL_MS)
    const priceFresh = Boolean(
      entry &&
      typeof entry.pricedAt === 'number' &&
      nowMs - entry.pricedAt < WISHLIST_ITAD_PRICE_TTL_MS
    )

    if (!priceFresh) {
      needed.push({
        key,
        title: g.title,
        itadId: idFresh ? entry.itadId : null,
      })
    }
  }

  return needed
}

/**
 * Returns true if the game's price has been successfully checked (either via live ITAD cache or snapshot).
 */
export function isWishlistPriceChecked(game, cache = {}, matchedDeal = null) {
  if (matchedDeal) return true
  if (!game?.title) return false
  const key = titleKey(game.title)
  const entry = cache?.[key]
  return Boolean(entry && typeof entry.pricedAt === 'number' && entry.pricedAt > 0)
}

/**
 * Fetches /api/itad-prices sequentially in batches of 25.
 * Stops cleanly on abort, HTTP 429 rate limits, or upstream errors without marking
 * unchecked items as priced.
 */
export async function fetchWishlistPricesInBatches({
  needed = [],
  initialCache = {},
  fetchImpl,
  signal,
  nowFn = () => Date.now(),
  onBatchComplete,
  batchSize = WISHLIST_PRICE_BATCH_SIZE,
} = {}) {
  const updatedCache = { ...initialCache }
  if (!Array.isArray(needed) || needed.length === 0) {
    return { cache: updatedCache, batchesSent: 0, rateLimited: false, error: null }
  }

  let batchesSent = 0

  for (let i = 0; i < needed.length; i += batchSize) {
    if (signal?.aborted) {
      return { cache: updatedCache, batchesSent, rateLimited: false, error: null, aborted: true }
    }

    const chunk = needed.slice(i, i + batchSize)
    const ids = chunk.filter((x) => x.itadId).map((x) => x.itadId)
    const titles = chunk.filter((x) => !x.itadId).map((x) => x.title)

    let res
    try {
      res = await fetchImpl('/api/itad-prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, titles }),
        signal,
      })
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) {
        return { cache: updatedCache, batchesSent, rateLimited: false, error: null, aborted: true }
      }
      return {
        cache: updatedCache,
        batchesSent,
        rateLimited: false,
        error: err?.message || 'Network error',
      }
    }

    if (res.status === 429) {
      return {
        cache: updatedCache,
        batchesSent,
        rateLimited: true,
        error: 'Rate limit reached (HTTP 429)',
      }
    }

    if (!res.ok) {
      return {
        cache: updatedCache,
        batchesSent,
        rateLimited: false,
        error: `HTTP ${res.status}`,
      }
    }

    const data = await res.json()
    const returned = data?.prices || {}
    const stamp = nowFn()
    batchesSent += 1

    for (const item of chunk) {
      const lookupKey = item.itadId || item.title
      if (Object.prototype.hasOwnProperty.call(returned, lookupKey)) {
        const payload = returned[lookupKey]
        updatedCache[item.key] = {
          itadId: payload?.itadId || item.itadId || null,
          deal: payload?.deal || null,
          resolvedAt: payload?.itadId ? stamp : updatedCache[item.key]?.resolvedAt || stamp,
          pricedAt: stamp,
        }
      }
    }

    onBatchComplete?.({ ...updatedCache })
  }

  return { cache: updatedCache, batchesSent, rateLimited: false, error: null }
}
