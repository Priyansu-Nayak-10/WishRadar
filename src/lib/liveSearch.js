import { formatDealPrice, formatDealTitle, formatShortStoreName } from './dealsData.js'
import { isMetaQuestItem } from './freeGames.js'
import {
  compareSearchCandidates,
  matchesSearchText,
  normalizeSearchText,
} from './searchNormalize.js'

/**
 * Filters already-loaded local snapshot and user list items for instant search results.
 */
export function searchLocalCatalog(query, { deals = [], freeGames = [], wishlist = [], library = [] } = {}) {
  const norm = normalizeSearchText(query)
  if (!norm || norm.length < 2) return []

  const results = []
  const seenKeys = new Set()

  const pushItem = (raw, source) => {
    const title = formatDealTitle(raw?.title || raw?.name) || raw?.title || raw?.name || ''
    if (!title || !matchesSearchText(title, query)) return

    const id = raw?.itadId || null
    const key = id ? `id:${id}` : `t:${normalizeSearchText(title)}`
    if (seenKeys.has(key)) return
    seenKeys.add(key)

    const priceNum = raw?.price != null ? Number(raw.price) : null
    const cutNum = raw?.cut != null ? Number(raw.cut) : 0
    const isFree = source === 'free' || (priceNum === 0 && cutNum >= 100)
    const priceLabel = isFree
      ? 'Free'
      : priceNum != null && Number.isFinite(priceNum)
        ? formatDealPrice(priceNum)
        : null

    results.push({
      id: id || key,
      itadId: id,
      steamAppId: raw?.steamAppId || null,
      title,
      image: raw?.image || raw?.thumbnail || raw?.background_image || null,
      priceLabel,
      cut: cutNum > 0 ? Math.round(cutNum) : 0,
      store: raw?.shop?.name ? formatShortStoreName(raw.shop.name) : raw?.store || raw?.platform || null,
      isFree,
      source,
      raw,
    })
  }

  for (const g of freeGames || []) pushItem(g, 'free')
  for (const d of deals || []) pushItem(d, 'deal')
  for (const w of wishlist || []) pushItem(w, 'wishlist')
  for (const l of library || []) pushItem(l, 'library')

  return results
}

/**
 * Normalizes an upstream /api/itad-search item into the unified live dropdown item shape.
 */
export function normalizeUpstreamSearchItem(item) {
  if (!item) return null
  const title = item.title || item.name || ''
  if (!title) return null

  const pState = item.priceInfo?.state
  const priceLabel =
    pState === 'free'
      ? 'Free'
      : pState === 'sale' || pState === 'price'
        ? formatDealPrice(item.priceInfo.price)
        : null

  return {
    id: item.itadId || item.id || `t:${normalizeSearchText(title)}`,
    itadId: item.itadId || item.id || null,
    steamAppId: item.steamAppId || null,
    title,
    image: item.image || item.background_image || null,
    priceLabel,
    cut: pState === 'sale' && Number(item.priceInfo?.cut) > 0 ? Math.round(item.priceInfo.cut) : 0,
    store: item.priceInfo?.store || null,
    isFree: pState === 'free',
    source: 'itad',
    raw: item,
  }
}

/**
 * Merges local snapshot results and upstream ITAD results, dedupes by itadId or normalized title,
 * ranks by match quality, and returns up to `limit` items.
 */
export function mergeAndRankLiveResults(localResults = [], upstreamResults = [], query = '', limit = 8) {
  const merged = new Map()

  const add = (item) => {
    if (!item?.title || isMetaQuestItem(item) || isMetaQuestItem(item.raw)) return
    const key = item.itadId ? `id:${item.itadId}` : `t:${normalizeSearchText(item.title)}`
    const existing = merged.get(key)
    if (!existing) {
      merged.set(key, item)
      return
    }
    // Prefer entry with image or priceLabel
    merged.set(key, {
      ...existing,
      image: existing.image || item.image || null,
      priceLabel: existing.priceLabel || item.priceLabel || null,
      cut: existing.cut || item.cut || 0,
      store: existing.store || item.store || null,
      steamAppId: existing.steamAppId || item.steamAppId || null,
    })
  }

  for (const item of localResults || []) add(item)
  for (const raw of upstreamResults || []) {
    const normItem = raw?.raw ? raw : normalizeUpstreamSearchItem(raw)
    if (normItem) add(normItem)
  }

  return Array.from(merged.values())
    .sort((a, b) => {
      const cmp = compareSearchCandidates(a, b, query, {
        getTitle: (x) => x.title,
        getHasPrice: (x) => Boolean(x.priceLabel),
        getIsDlc: (x) => String(x.raw?.type || '').toLowerCase() === 'dlc',
      })
      if (cmp !== 0) return cmp
      // Prefer items with price/deals when rank ties
      const aHasPrice = a.priceLabel ? 0 : 1
      const bHasPrice = b.priceLabel ? 0 : 1
      if (aHasPrice !== bHasPrice) return aHasPrice - bHasPrice
      return a.title.localeCompare(b.title)
    })
    .slice(0, limit)
}

export function mapLiveItemToModalInput(item) {
  if (!item) return null
  const raw = item.raw || item
  return {
    name: item.title,
    title: item.title,
    image: item.image || raw.image || raw.background_image || null,
    background_image: item.image || raw.background_image || raw.image || null,
    steamAppId: item.steamAppId || raw.steamAppId || null,
    itadId: item.itadId || raw.itadId || null,
    slug: raw.slug || null,
    released: raw.released || null,
    rating: raw.rating || null,
    genres: Array.isArray(raw.genres) ? raw.genres : [],
    platforms: Array.isArray(raw.platforms) ? raw.platforms : ['PC'],
    stores: Array.isArray(raw.stores) ? raw.stores : [],
    isFree: Boolean(item.isFree),
    source: item.source || 'search',
  }
}
