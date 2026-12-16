import { useCallback, useEffect, useState, useMemo } from 'react'
import { loadSnapshot } from './snapshots.js'
import { useNow } from './nowStore.js'

export const ITAD_DEALS_URL = '/data/itad-deals.json'
const DEALS_CACHE_KEY = 'wishradar_itad_deals_v2'
const DEALS_CACHE_VERSION = 2
const DEALS_CACHE_TTL_MS = 10 * 60 * 1000
const STALE_THRESHOLD_MS = 3 * 60 * 60 * 1000

export const STORE_NAMES = {
  '61': 'Steam',
  '16': 'Epic Game Store',
  '52': 'EA Store',
  '48': 'Microsoft Store',
}

export const STORE_SLUGS = {
  '61': 'steam',
  '16': 'epic',
  '52': 'ea',
  '48': 'microsoft',
}

export const SLUG_TO_STORE_ID = {
  steam: '61',
  epic: '16',
  ea: '52',
  microsoft: '48',
  ms: '48',
  xbox: '48',
}

export function formatStoreName(name) {
  if (name == null) return ''
  if (typeof name === 'object') {
    const nested = name.name ?? name.store ?? name.shop ?? name.id
    return nested != null && nested !== name ? formatStoreName(nested) : ''
  }
  if (typeof name === 'number') {
    const byId = STORE_NAMES[String(name)]
    return byId ? formatStoreName(byId) : ''
  }
  if (typeof name !== 'string') return ''
  const trimmed = name.trim()
  if (!trimmed) return ''
  if (STORE_NAMES[trimmed]) return formatStoreName(STORE_NAMES[trimmed])
  if (trimmed === 'Epic Game Store' || trimmed.includes('Epic')) return 'Epic'
  if (trimmed === 'EA Store' || trimmed === 'Origin') return 'EA Store'
  if (trimmed === 'Microsoft Store' || trimmed.includes('Microsoft') || trimmed.includes('Xbox')) return 'Microsoft Store'
  return trimmed
}

export function formatDealTitle(rawTitle) {
  if (!rawTitle || typeof rawTitle !== 'string') return ''
  const trimmed = rawTitle.trim()

  // Only attempt bilingual separation if title contains non-Latin / Arabic script
  const hasArabicOrNonLatin = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(trimmed)
  if (!hasArabicOrNonLatin) {
    return trimmed
  }

  // If title has a bilingual separator like "English - Arabic" (e.g. "Umm Oyoun - ام عيون"), keep the English/Latin part
  const parts = trimmed.split(/\s*[-/|]\s*/)
  if (parts.length > 1) {
    const englishPart = parts.find((p) => /[a-zA-Z]/.test(p) && !/[\u0600-\u06FF\u0750-\u077F]/.test(p))
    if (englishPart && englishPart.trim().length > 1) {
      return englishPart.trim()
    }
  }
  // Strip trailing Arabic script if attached
  return trimmed.replace(/\s*[-/]?\s*[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+.*$/, '').trim() || trimmed
}

const INR_WHOLE_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const INR_PAISE_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatDealPrice(amount) {
  if (amount == null || amount === '') return '-'
  const val = Number(amount)
  if (!Number.isFinite(val)) return '-'
  if (val === 0) return 'Free'
  const hasPaise = Math.abs(val - Math.trunc(val)) > 0.001
  return hasPaise ? INR_PAISE_FORMATTER.format(val) : INR_WHOLE_FORMATTER.format(val)
}

export function formatDealExpiry(expiry, now = Date.now()) {
  if (!expiry) return null
  const ms = Date.parse(expiry)
  if (!Number.isFinite(ms)) return null
  const diff = ms - now
  if (diff <= 0) return 'Ended'

  const hoursTotal = Math.floor(diff / 3600000)
  if (hoursTotal < 72) {
    const days = Math.floor(hoursTotal / 24)
    const hours = hoursTotal % 24
    if (days > 0) return `Ends in ${days}d ${hours}h`
    if (hours > 0) return `Ends in ${hours}h`
    const mins = Math.max(1, Math.floor(diff / 60000))
    return `Ends in ${mins}m`
  }

  const formatted = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms))
  return `Ends ${formatted}`
}

/**
 * Compact time chip for single-line DealCard meta rows ("2d 10h left", "14h left", "Ends 7 Dec").
 */
export function formatShortDealTime(expiry, now = Date.now()) {
  if (!expiry) return null
  const ms = Date.parse(expiry)
  if (!Number.isFinite(ms)) return null
  const diff = ms - now
  if (diff <= 0) return 'Ended'

  const hoursTotal = Math.floor(diff / 3600000)
  if (hoursTotal < 72) {
    const days = Math.floor(hoursTotal / 24)
    const hours = hoursTotal % 24
    if (days > 0) return hours > 0 ? `${days}d ${hours}h left` : `${days}d left`
    if (hours > 0) return `${hours}h left`
    const mins = Math.max(1, Math.floor(diff / 60000))
    return `${mins}m left`
  }

  const formatted = new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms))
  return `Ends ${formatted}`
}

export function formatShortStoreName(name = '') {
  const s = formatStoreName(name)
  if (s === 'Epic Games' || s === 'Epic Game Store') return 'Epic'
  if (s === 'Microsoft Store') return 'MS Store'
  if (s === 'EA Store') return 'EA'
  return s
}

/**
 * Selects up to 2 badges for a DealCard.
 * Slot 1: Discount pill (always first if cut > 0).
 * Slot 2: Priority order: Lowest ever -> Top pick -> Tier -> New low.
 * Returns { badges, tooltip } so hidden attributes remain available in title tooltip.
 */
export function selectDealBadges(deal = {}) {
  const badges = []
  const details = []
  const discount = Math.round(Number(deal?.cut || 0))

  if (discount > 0) {
    badges.push({ type: 'discount', label: `-${discount}%` })
    details.push(`${discount}% off`)
  }

  if (deal?.isLowestEver) details.push('Lowest ever')
  if (deal?.topPick) details.push('Top pick')
  if (deal?.tier) details.push(`Tier: ${deal.tier}`)
  if (deal?.isNewLow && !deal?.isLowestEver) details.push('New low')

  if (badges.length < 2) {
    if (deal?.isLowestEver) {
      badges.push({ type: 'record', label: 'Lowest' })
    } else if (deal?.topPick) {
      badges.push({ type: 'top-pick', label: 'Pick' })
    } else if (deal?.tier) {
      badges.push({ type: 'tier', tier: deal.tier, label: deal.tier })
    } else if (deal?.isNewLow) {
      badges.push({ type: 'accent', label: 'New low' })
    }
  }

  return {
    badges: badges.slice(0, 2),
    tooltip: details.join(' · '),
  }
}

export function isDealActive(deal, now = Date.now()) {
  if (!deal || typeof deal !== 'object') return false
  const expiry = deal.expiry || deal.endsAt || deal.validUntil
  if (!expiry) return true // deals with no end date stay
  const ms = Date.parse(expiry)
  if (!Number.isFinite(ms)) return true
  return ms > now
}

export function formatUpdatedAgo(generatedAt, now = Date.now()) {
  if (!generatedAt) return ''
  const ms = Date.parse(generatedAt)
  if (!Number.isFinite(ms)) return ''
  const diffMs = Math.max(0, now - ms)
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Updated just now'
  if (mins < 60) return `Updated ${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `Updated ${hours}h ago`
  const days = Math.floor(hours / 24)
  return `Updated ${days}d ago`
}

export function getDealImageUrl(deal) {
  if (deal?.image) return deal.image
  if (deal?.steamAppId) {
    return `https://cdn.cloudflare.steamstatic.com/steam/apps/${deal.steamAppId}/header.jpg`
  }
  return null
}

const EDITION_PATTERN =
  /\b(deluxe|ultimate|gold|complete|goty|game of the year|definitive|collector(?:'s)?|premium|special|digital deluxe|enhanced|anniversary|royal|director(?:'s)? cut)\b/i

export function extractBaseAndEdition(title = '') {
  const raw = String(title || '').toLowerCase()
  const editionMatch = raw.match(EDITION_PATTERN)
  const edition = editionMatch ? editionMatch[1].replace(/['’]s/g, '').trim() : 'base'

  const normalizedBase = raw
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(standard\s+edition|edition)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return { base: normalizedBase, edition }
}

export function matchDealForGame(game, deals = []) {
  if (!game || !Array.isArray(deals) || deals.length === 0) return null
  const gameTitle = game.name || game.title || ''
  const gameSteamId = game.steamAppId || game.steamAppID || null

  if (gameSteamId) {
    const bySteam = deals.find(
      (d) => d?.steamAppId && String(d.steamAppId) === String(gameSteamId)
    )
    if (bySteam) return bySteam
  }

  const target = extractBaseAndEdition(gameTitle)
  if (!target.base) return null

  return (
    deals.find((d) => {
      if (!d?.title) return false
      const candidate = extractBaseAndEdition(d.title)
      return candidate.base === target.base && candidate.edition === target.edition
    }) || null
  )
}

export function selectTopDeals(allDeals, limit = 8, now = Date.now()) {
  if (!Array.isArray(allDeals) || allDeals.length === 0) return []
  const valid = allDeals.filter(
    (d) => d && typeof d === 'object' && (d.type === 'game' || !d.type) && isDealActive(d, now)
  )

  const over50 = valid.filter((d) => Number(d.cut) >= 50)
  if (over50.length >= limit) {
    return over50.slice(0, limit)
  }

  const over30 = valid.filter((d) => Number(d.cut) >= 30)
  if (over30.length >= limit) {
    return over30.slice(0, limit)
  }

  return valid.slice(0, limit)
}

export function selectHeroDeals(allDeals, count = 3, now = Date.now()) {
  if (!Array.isArray(allDeals) || allDeals.length === 0) return []

  const withImages = allDeals.filter((deal) => {
    if (!deal || typeof deal !== 'object') return false
    if (deal.type && deal.type !== 'game') return false
    if (!isDealActive(deal, now)) return false
    return Boolean(deal.image || deal.steamAppId)
  })

  const seen = new Set()
  const unique = []
  for (const d of withImages) {
    const key = d.itadId || d.title?.toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    unique.push(d)
  }

  const topPicks = unique.filter((d) => d.topPick)
  if (topPicks.length >= count) return topPicks.slice(0, count)

  const over50 = unique.filter((d) => Number(d.cut) >= 50)
  if (over50.length >= count) return over50.slice(0, count)

  const over30 = unique.filter((d) => Number(d.cut) >= 30)
  if (over30.length >= count) return over30.slice(0, count)

  return unique.slice(0, count)
}

// ─── URL Query Parsing & Serialization ─────────────────────────────────────────
export const MAX_PRICE_CAP = 5000

export function parseDealsParams(searchString = '') {
  const params = new URLSearchParams(searchString)
  const rawStore = params.get('store') || ''
  const store = SLUG_TO_STORE_ID[rawStore.toLowerCase()] || rawStore
  const rawMax = Number(params.get('maxPrice'))
  const rawPage = parseInt(params.get('page') || '1', 10)

  return {
    store,
    tier: params.get('tier') || 'all',
    minDiscount: params.get('min') || '0',
    sort: params.get('sort') || 'deals',
    q: params.get('q') || '',
    lowestOnly: params.get('lowest') === 'true' || params.get('lowest') === '1',
    wellReviewed: params.get('reviewed') === 'true' || params.get('reviewed') === '1',
    maxPrice: Number.isFinite(rawMax) && rawMax > 0 && rawMax <= MAX_PRICE_CAP ? rawMax : MAX_PRICE_CAP,
    page: Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1,
  }
}

export function serializeDealsParams(state = {}) {
  const params = new URLSearchParams()

  if (state.store) {
    const slug = STORE_SLUGS[String(state.store)] || state.store
    params.set('store', slug)
  }
  if (state.tier && state.tier !== 'all') {
    params.set('tier', state.tier.toLowerCase())
  }
  if (state.minDiscount && state.minDiscount !== '0') {
    params.set('min', state.minDiscount)
  }
  if (state.sort && state.sort !== 'deals') {
    params.set('sort', state.sort)
  }
  if (state.q && state.q.trim()) {
    params.set('q', state.q.trim())
  }
  if (state.lowestOnly) {
    params.set('lowest', '1')
  }
  if (state.wellReviewed) {
    params.set('reviewed', '1')
  }
  if (state.maxPrice != null && Number(state.maxPrice) < MAX_PRICE_CAP) {
    params.set('maxPrice', String(state.maxPrice))
  }
  if (state.page && Number(state.page) > 1) {
    params.set('page', String(state.page))
  }

  const str = params.toString()
  return str ? `?${str}` : ''
}

// ─── Filtering & Sorting Engine ───────────────────────────────────────────────
export function filterAndSortDeals(deals = [], filters = {}, now = Date.now()) {
  if (!Array.isArray(deals)) return []

  const {
    q = '',
    store = '',
    tier = 'all',
    minDiscount = '0',
    maxPrice = MAX_PRICE_CAP,
    lowestOnly = false,
    wellReviewed = false,
    sort = 'deals',
  } = filters

  const minDiscNum = Number(minDiscount) || 0
  const maxPriceNum = Number(maxPrice)
  const hasMaxCap = Number.isFinite(maxPriceNum) && maxPriceNum < MAX_PRICE_CAP
  const queryNorm = q.trim().toLowerCase()
  const tierNorm = (tier || 'all').toLowerCase()

  const filtered = deals.filter((deal) => {
    if (!deal || typeof deal !== 'object') return false
    if (!isDealActive(deal, now)) return false
    if (queryNorm && !(deal.title || '').toLowerCase().includes(queryNorm)) return false
    if (store && String(deal.shop?.id) !== String(store)) return false
    if (tierNorm !== 'all' && (deal.tier || '').toLowerCase() !== tierNorm) return false
    if (Number(deal.cut || 0) < minDiscNum) return false
    if (hasMaxCap && Number(deal.price || 0) > maxPriceNum) return false
    if (lowestOnly && !deal.isLowestEver) return false
    if (wellReviewed) {
      const hasSteamReviews = deal.reviewPercent != null && deal.reviewPercent >= 75
      const hasMetacritic = deal.metacritic != null && deal.metacritic >= 75
      const hasOpenCritic = deal.opencritic != null && deal.opencritic >= 75
      if (!hasSteamReviews && !hasMetacritic && !hasOpenCritic) return false
    }
    return true
  })

  return [...filtered].sort((a, b) => {
    if (sort === 'deals') {
      const scoreA = Number(a.score ?? a.cut ?? 0)
      const scoreB = Number(b.score ?? b.cut ?? 0)
      if (scoreA !== scoreB) return scoreB - scoreA
      return Number(b.cut || 0) - Number(a.cut || 0)
    }
    if (sort === 'savings') {
      return Number(b.cut || 0) - Number(a.cut || 0)
    }
    if (sort === 'price') {
      return Number(a.price || 0) - Number(b.price || 0)
    }
    if (sort === 'newest') {
      const dateA = a.releaseDate ? Date.parse(a.releaseDate) : 0
      const dateB = b.releaseDate ? Date.parse(b.releaseDate) : 0
      return dateB - dateA
    }
    if (sort === 'expiry') {
      const expA = a.expiry ? Date.parse(a.expiry) : Infinity
      const expB = b.expiry ? Date.parse(b.expiry) : Infinity
      const safeA = Number.isFinite(expA) ? expA : Infinity
      const safeB = Number.isFinite(expB) ? expB : Infinity
      return safeA - safeB
    }
    return 0
  })
}

// ─── Shared Snapshot Fetcher & Hook ───────────────────────────────────────────
let inFlightPromise = null
let memoryCache = null

export function getDealsErrorMessage(errorType) {
  if (errorType === 'not_found') {
    return 'No deals data file found. Snapshot will be generated soon.'
  }
  if (errorType === 'network_error') {
    return 'Network error loading deals. Check your connection and try again.'
  }
  if (errorType === 'invalid_data') {
    return 'Deals data is empty or invalid. Please try again later.'
  }
  return 'Could not load deals. Check your connection and try again.'
}

function readSessionCache() {
  try {
    if (typeof sessionStorage === 'undefined') return null
    const raw = sessionStorage.getItem(DEALS_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      parsed?.version === DEALS_CACHE_VERSION &&
      parsed?.data &&
      Array.isArray(parsed.data.deals) &&
      parsed.data.deals.length > 0 &&
      parsed.data.deals[0]?.itadId &&
      typeof parsed.data.deals[0]?.price === 'number' &&
      Date.now() - parsed.time < DEALS_CACHE_TTL_MS
    ) {
      return parsed.data
    }
  } catch {
    // Ignore storage errors
  }
  return null
}

function writeSessionCache(data) {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(
        DEALS_CACHE_KEY,
        JSON.stringify({ version: DEALS_CACHE_VERSION, time: Date.now(), data })
      )
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchDealsData(forceRefresh = false) {
  if (!forceRefresh && memoryCache) {
    return memoryCache
  }
  if (!forceRefresh) {
    const cached = readSessionCache()
    if (cached) {
      memoryCache = cached
      return cached
    }
  }
  if (!forceRefresh && inFlightPromise) {
    return inFlightPromise
  }

  inFlightPromise = (async () => {
    try {
      const snapshot = await loadSnapshot('itad-deals', { refresh: forceRefresh })

      if (!snapshot || typeof snapshot !== 'object') {
        throw new Error('INVALID_DATA: Deals snapshot root is not an object')
      }

      const rawDeals = Array.isArray(snapshot?.deals) ? snapshot.deals : []
      const free = Array.isArray(snapshot?.free) ? snapshot.free : []
      const stores = Array.isArray(snapshot?.shops) ? snapshot.shops : []
      const generatedAt = snapshot?.generatedAt || null

      // Validate and filter items; skip malformed entries instead of throwing
      const deals = rawDeals.filter((d) => {
        if (!d || typeof d !== 'object') return false
        if (!d.itadId || !d.title) return false
        const price = Number(d.price)
        if (!Number.isFinite(price) || price < 0) return false
        return true
      })

      if (deals.length === 0) {
        throw new Error('NO_DEALS: Deals snapshot contains 0 valid game deals')
      }

      const result = {
        deals,
        free,
        stores,
        generatedAt,
        error: false,
        errorType: null,
      }
      memoryCache = result
      writeSessionCache(result)
      return result
    } finally {
      inFlightPromise = null
    }
  })()

  return inFlightPromise
}

export function useDealsData({ enabled = true } = {}) {
  const initial = memoryCache || readSessionCache()
  const [state, setState] = useState(() => ({
    deals: initial?.deals || [],
    free: initial?.free || [],
    stores: initial?.stores || [],
    generatedAt: initial?.generatedAt || null,
    loading: !initial,
    error: false,
    errorType: null,
    errorMessage: '',
  }))
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!enabled) return undefined
    let cancelled = false

    async function load() {
      setState((prev) => ({
        ...prev,
        loading: prev.deals.length === 0,
        error: false,
        errorType: null,
        errorMessage: '',
      }))
      try {
        const result = await fetchDealsData(reloadKey > 0)
        if (cancelled) return
        setState({
          deals: result.deals,
          free: result.free,
          stores: result.stores,
          generatedAt: result.generatedAt,
          loading: false,
          error: false,
          errorType: null,
          errorMessage: '',
        })
      } catch (err) {
        if (cancelled) return

        if (import.meta.env.DEV) {
          console.error('[useDeals] Snapshot load failed:', err?.message || err)
        }

        let type = 'network_error'
        if (err?.message?.startsWith('NOT_FOUND')) {
          type = 'not_found'
        } else if (err?.message?.startsWith('INVALID_DATA') || err?.message?.startsWith('NO_DEALS')) {
          type = 'invalid_data'
        } else if (
          err?.name === 'TypeError' ||
          err?.message?.startsWith('NETWORK_ERROR') ||
          err?.message?.includes('Failed to fetch')
        ) {
          type = 'network_error'
        }

        setState((prev) => ({
          ...prev,
          loading: false,
          error: prev.deals.length === 0,
          errorType: prev.deals.length === 0 ? type : null,
          errorMessage: prev.deals.length === 0 ? getDealsErrorMessage(type) : '',
        }))
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [reloadKey, enabled])

  const reload = useCallback(() => {
    memoryCache = null
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(DEALS_CACHE_KEY)
      }
    } catch {}
    setReloadKey((k) => k + 1)
  }, [])

  return {
    ...state,
    reload,
  }
}

export function useDeals({ subscribeToTime = false, enabled = true } = {}) {
  const data = useDealsData({ enabled })
  const now = useNow(subscribeToTime)

  const ageMs = data.generatedAt ? Math.max(0, now - Date.parse(data.generatedAt)) : 0
  const isStale = Boolean(data.generatedAt) && Number.isFinite(ageMs) && ageMs > STALE_THRESHOLD_MS

  const activeDeals = useMemo(() => {
    return (data.deals || []).filter((deal) => isDealActive(deal, now))
  }, [data.deals, now])

  return {
    ...data,
    deals: activeDeals,
    allDeals: data.deals,
    now,
    updatedLabel: formatUpdatedAgo(data.generatedAt, now),
    isStale,
  }
}
