export const SEARCH_PAGE_SIZE = 10

export const SEARCH_FILTER_CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'games', label: 'Games' },
  { id: 'editions', label: 'Editions' },
  { id: 'bundles', label: 'Bundles' },
  { id: 'sale', label: 'On sale' },
]

function isUnreleasedItem(item, nowMs = Date.now()) {
  if (!item) return false
  if (item.tba === true) return true
  if (item.released) {
    const ms = Date.parse(item.released)
    if (Number.isFinite(ms) && ms > nowMs) return true
  }
  const t = String(item.title || item.name || '')
  if (/\bgrand theft auto vi\b/i.test(t)) return true
  return false
}

/**
 * Maps an ITAD search result (or RAWG fallback item) into GameCard props.
 */
export function mapSearchResultToCardProps(item, nowMs = Date.now()) {
  if (!item) return null
  const title = item.title || item.name || 'Untitled'
  const image = item.image || item.background_image || null
  const steamAppId = item.steamAppId || null

  const editionLabel = item.editionLabel || 'Base Game'
  const editionTone = item.editionTone || 'base'
  const badge =
    editionLabel && editionLabel !== 'Base Game'
      ? { label: editionLabel, tone: editionTone }
      : null

  const year = item.released ? String(item.released).slice(0, 4) : null
  const rating = Number(item.rating) > 0 ? Number(item.rating) : null
  const platforms = Array.isArray(item.platforms) ? item.platforms : []
  const genres = Array.isArray(item.genres) ? item.genres.slice(0, 2) : []

  const bestPrice = item.bestPrice || null
  let priceInfo

  if (bestPrice && typeof bestPrice.price === 'number') {
    const cut = Math.round(Number(bestPrice.cut || 0))
    if (cut > 0) {
      priceInfo = {
        state: 'sale',
        price: bestPrice.price,
        regular: bestPrice.regular ?? bestPrice.price,
        cut,
        store: bestPrice.store || 'Store',
        historyLow: item.historyLow ?? null,
      }
    } else {
      priceInfo = {
        state: 'full',
        price: bestPrice.price,
        regular: bestPrice.regular ?? bestPrice.price,
        cut: 0,
        store: bestPrice.store || 'Store',
        historyLow: item.historyLow ?? null,
      }
    }
  } else if (isUnreleasedItem(item, nowMs)) {
    priceInfo = {
      state: 'unreleased',
      historyLow: null,
    }
  } else {
    priceInfo = {
      state: 'no_deal',
      historyLow: item.historyLow ?? null,
    }
  }

  return {
    id: item.itadId || item.id || title,
    title,
    image,
    steamAppId,
    badge,
    year,
    rating,
    platforms,
    genres,
    priceInfo,
    editionTone,
    rawType: item.type || 'game',
  }
}

export function matchesSearchFilter(item, filterId = 'all') {
  if (!item) return false
  if (!filterId || filterId === 'all') return true
  const tone = item.editionTone || 'base'
  const rawType = String(item.type || item.rawType || 'game').toLowerCase()
  const cut = Number(item.bestPrice?.cut || 0)

  if (filterId === 'sale') return item.bestPrice != null && cut > 0
  if (filterId === 'bundles') return tone === 'bundle' || rawType === 'bundle' || rawType === 'package'
  if (filterId === 'editions') return tone === 'edition'
  if (filterId === 'games') return tone === 'base' && rawType === 'game'
  return true
}

export function computeSearchFilterCounts(items = []) {
  const counts = { all: 0, games: 0, editions: 0, bundles: 0, sale: 0 }
  if (!Array.isArray(items)) return counts
  counts.all = items.length
  for (const item of items) {
    if (matchesSearchFilter(item, 'games')) counts.games++
    if (matchesSearchFilter(item, 'editions')) counts.editions++
    if (matchesSearchFilter(item, 'bundles')) counts.bundles++
    if (matchesSearchFilter(item, 'sale')) counts.sale++
  }
  return counts
}

export function filterSearchResults(items = [], filterId = 'all', platform = 'All') {
  if (!Array.isArray(items)) return []
  return items.filter((item) => {
    if (!matchesSearchFilter(item, filterId)) return false
    if (platform && platform !== 'All' && Array.isArray(item.platforms) && item.platforms.length > 0) {
      const pTarget = platform.toLowerCase()
      const hasMatch = item.platforms.some((p) => {
        const name = String(p?.platform?.name || p?.name || p || '').toLowerCase()
        if (pTarget === 'pc') return name.includes('pc') || name.includes('windows')
        if (pTarget === 'playstation') return name.includes('playstation') || name.includes('ps')
        if (pTarget === 'xbox') return name.includes('xbox')
        return name.includes(pTarget)
      })
      if (!hasMatch) return false
    }
    return true
  })
}

function getPriceBucketRank(item, nowMs) {
  const bp = item?.bestPrice
  if (bp && typeof bp.price === 'number') {
    return Number(bp.cut || 0) > 0 ? 0 : 1
  }
  return isUnreleasedItem(item, nowMs) ? 3 : 2
}

export function sortSearchResults(items = [], sortBy = 'sale_first', nowMs = Date.now()) {
  if (!Array.isArray(items)) return []
  if (sortBy === 'relevant') return items

  return items
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      if (sortBy === 'sale_first') {
        const ra = getPriceBucketRank(a.item, nowMs)
        const rb = getPriceBucketRank(b.item, nowMs)
        if (ra !== rb) return ra - rb
        return a.idx - b.idx
      }
      if (sortBy === 'price') {
        const pa = typeof a.item?.bestPrice?.price === 'number' ? a.item.bestPrice.price : Infinity
        const pb = typeof b.item?.bestPrice?.price === 'number' ? b.item.bestPrice.price : Infinity
        if (pa !== pb) return pa - pb
        const ra = getPriceBucketRank(a.item, nowMs)
        const rb = getPriceBucketRank(b.item, nowMs)
        if (ra !== rb) return ra - rb
        return a.idx - b.idx
      }
      if (sortBy === 'discount') {
        const ca = Number(a.item?.bestPrice?.cut ?? -1)
        const cb = Number(b.item?.bestPrice?.cut ?? -1)
        if (ca !== cb) return cb - ca
        return a.idx - b.idx
      }
      return a.idx - b.idx
    })
    .map((entry) => entry.item)
}

export function paginateSearchResults(items = [], page = 1, pageSize = SEARCH_PAGE_SIZE) {
  const total = Array.isArray(items) ? items.length : 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages)
  const start = (safePage - 1) * pageSize
  return {
    pageItems: Array.isArray(items) ? items.slice(start, start + pageSize) : [],
    safePage,
    totalPages,
    total,
  }
}
