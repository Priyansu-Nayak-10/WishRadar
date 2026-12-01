import { fetchWithTimeout, loadSnapshot } from './snapshots.js'
import { titleKey } from './wishlistAlerts.js'

const RAWG_BASE = 'https://api.rawg.io/api/games'
const RAWG_CACHE_MS = 12 * 60 * 60 * 1000
const ITAD_SEARCH_CACHE_MS = 15 * 60 * 1000

const rawgKey = import.meta.env?.VITE_RAWG_API_KEY?.trim()

export const hasRawgKey = Boolean(rawgKey)

// ─── Platform filter mapping ─────────────────────────────────────────────────
const PLATFORM_IDS = {
  All: '',
  PC: '4',
  PlayStation: '187,18',   // PS5, PS4
  Xbox: '186,1',           // Xbox Series, Xbox One
}

async function fetchCachedJson(url, cacheKey, cacheMs) {
  let staleCache

  try {
    const cached = sessionStorage.getItem(cacheKey)
    if (cached) {
      staleCache = JSON.parse(cached)
      if (Date.now() - staleCache.time < cacheMs) return staleCache.data
    }
  } catch {
    // Fetch fresh data if session storage is unavailable or invalid.
  }

  try {
    const response = await fetchWithTimeout(url)
    if (!response.ok) throw new Error(`Request failed (${response.status})`)
    const data = await response.json()
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ time: Date.now(), data }))
    } catch {
      // Keep the fetched data available even if browser storage is blocked.
    }
    return data
  } catch (error) {
    if (staleCache?.data) return staleCache.data
    throw error
  }
}

export async function fetchRawgGames(parameters, cacheLabel, cacheMs = RAWG_CACHE_MS) {
  if (!rawgKey) {
    throw new Error('Add your free RAWG API key to .env.local to load game discovery data.')
  }

  const query = new URLSearchParams(parameters)
  query.set('key', rawgKey)
  const cacheKey = `wishradar_rawg_${cacheLabel}`
  return fetchCachedJson(`${RAWG_BASE}?${query}`, cacheKey, cacheMs)
}

// ─── Multi-variant search with smart ranking ─────────────────────────────────
import {
  normalizeQuery,
  generateVariants,
  expandAlias,
  dedupeGames,
  rankAndFilter,
} from './searchRank.js'
import { normalizeRawgStore } from './rawgStores.js'

const suggestionMemoryCache = new Map()
const itadSearchMemoryCache = new Map()
const gameStoresMemoryCache = new Map()

/**
 * Searches the ITAD-backed /api/itad-search endpoint with sessionStorage & memory caching.
 */
export async function fetchItadSearch(rawQuery, { limit = 20, signal } = {}) {
  const norm = normalizeQuery(rawQuery)
  if (!norm || norm.length < 2) return []

  const cacheKey = `wishradar_itad_search_${norm.toLowerCase()}__${limit}`
  if (itadSearchMemoryCache.has(cacheKey)) {
    const entry = itadSearchMemoryCache.get(cacheKey)
    if (Date.now() - entry.time < ITAD_SEARCH_CACHE_MS) {
      return entry.data
    }
  }

  try {
    const cached = sessionStorage.getItem(cacheKey)
    if (cached) {
      const parsed = JSON.parse(cached)
      if (parsed && Date.now() - parsed.time < ITAD_SEARCH_CACHE_MS && Array.isArray(parsed.data)) {
        itadSearchMemoryCache.set(cacheKey, parsed)
        return parsed.data
      }
    }
  } catch {
    // Ignore sessionStorage errors
  }

  const response = await fetchWithTimeout(
    `/api/itad-search?q=${encodeURIComponent(norm)}&limit=${limit}`,
    { signal }
  )
  if (!response.ok) {
    const err = new Error(`ITAD_SEARCH_ERROR_${response.status}`)
    err.status = response.status
    throw err
  }

  const data = await response.json()
  const results = Array.isArray(data?.results) ? data.results : []
  const payload = { time: Date.now(), data: results }
  itadSearchMemoryCache.set(cacheKey, payload)

  try {
    sessionStorage.setItem(cacheKey, JSON.stringify(payload))
  } catch {
    // Ignore quota errors
  }

  return results
}

/**
 * Best-effort RAWG enrichment for ITAD search results.
 * Matches by normalized title and attaches rating, released, genres, platforms, and fallback image.
 * Never throws: returns ITAD results untouched if RAWG is unavailable or has no match.
 */
export async function enrichItadResultsWithRawg(itadResults = [], rawQuery = '', category = 'All', signal) {
  if (!Array.isArray(itadResults) || itadResults.length === 0 || !rawgKey) {
    return itadResults
  }

  try {
    const rawgList = await rawgSearch(normalizeQuery(rawQuery), category, signal).catch(() => [])
    if (!Array.isArray(rawgList) || rawgList.length === 0) return itadResults

    const byKey = new Map()
    for (const r of rawgList) {
      if (!r?.name) continue
      const k = titleKey(r.name)
      if (k && !byKey.has(k)) byKey.set(k, r)
    }

    return itadResults.map((item) => {
      const k = titleKey(item.title || item.name)
      const match = byKey.get(k)
      if (!match) return item
      return {
        ...item,
        rawgId: match.id,
        rating: item.rating ?? match.rating ?? null,
        released: item.released ?? match.released ?? null,
        genres: item.genres?.length ? item.genres : (match.genres || []),
        platforms: item.platforms?.length ? item.platforms : (match.platforms || []),
        short_screenshots: match.short_screenshots || item.short_screenshots || [],
        image: item.image || match.background_image || null,
        background_image: item.background_image || item.image || match.background_image || null,
      }
    })
  } catch {
    return itadResults
  }
}

/**
 * Lightweight typeahead search for suggestions:
 * Uses ITAD-backed search first (so editions, bundles, and prices appear),
 * falling back to RAWG only if ITAD search fails.
 */
export async function fetchRawgSuggestions(rawQuery, category = 'All', signal) {
  const norm = normalizeQuery(rawQuery)
  if (!norm || norm.length < 2) return []

  const cacheKey = `sug_${norm.toLowerCase()}__${category || 'All'}`
  if (suggestionMemoryCache.has(cacheKey)) {
    return suggestionMemoryCache.get(cacheKey)
  }

  try {
    const itadResults = await fetchItadSearch(norm, { limit: 8, signal })
    const enriched = await enrichItadResultsWithRawg(itadResults, norm, category, signal)
    suggestionMemoryCache.set(cacheKey, enriched)
    return enriched
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    // Fallback to RAWG if ITAD search is unavailable
    if (!rawgKey) {
      throw err
    }
  }

  const params = new URLSearchParams({
    search: norm,
    page_size: '6',
    exclude_additions: 'true',
    key: rawgKey,
  })

  const platformIds = PLATFORM_IDS[category] || ''
  if (platformIds) params.set('platforms', platformIds)

  const response = await fetchWithTimeout(`${RAWG_BASE}?${params}`, { signal })
  if (!response.ok) {
    const err = new Error(`RAWG_ERROR_${response.status}`)
    err.status = response.status
    throw err
  }

  const data = await response.json()
  const rawList = Array.isArray(data.results) ? data.results : []
  const ranked = rankAndFilter(dedupeGames(rawList), norm).slice(0, 6)

  suggestionMemoryCache.set(cacheKey, ranked)
  return ranked
}

/**
 * Fetch available stores for a specific game, normalized with store names & URLs.
 */
export async function fetchGameStores(gameId, signal) {
  if (!gameId || !rawgKey) return []

  const idStr = String(gameId)
  if (gameStoresMemoryCache.has(idStr)) {
    return gameStoresMemoryCache.get(idStr)
  }

  try {
    const response = await fetchWithTimeout(`${RAWG_BASE}/${idStr}/stores?key=${rawgKey}`, { signal })
    if (!response.ok) return []
    const data = await response.json()
    const rawStores = Array.isArray(data.results) ? data.results : []
    const normalized = rawStores.map(normalizeRawgStore).filter(Boolean)
    gameStoresMemoryCache.set(idStr, normalized)
    return normalized
  } catch {
    return []
  }
}

/**
 * Run a single RAWG search with the given query string.
 * Uses the shared cache layer.  Respects AbortController signal.
 */
async function rawgSearch(query, category, signal, isVariant = false) {
  if (!rawgKey) {
    throw new Error('Add your free RAWG API key to .env.local to load game discovery data.')
  }

  const params = new URLSearchParams({
    search: query,
    page_size: '25',
    exclude_additions: 'true',
    search_precise: isVariant ? 'false' : (query.split(/\s+/).length >= 3 ? 'true' : 'false'),
  })

  const platformIds = PLATFORM_IDS[category] || ''
  if (platformIds) params.set('platforms', platformIds)

  params.set('key', rawgKey)

  const cacheKey = `wishradar_rawg_search_${query.toLowerCase()}_${category || 'All'}`

  // Check cache first
  try {
    const cached = sessionStorage.getItem(cacheKey)
    if (cached) {
      const parsed = JSON.parse(cached)
      if (Date.now() - parsed.time < RAWG_CACHE_MS) return parsed.data
    }
  } catch { /* continue to fetch */ }

  const response = await fetchWithTimeout(`${RAWG_BASE}?${params}`, { signal })
  if (!response.ok) throw new Error(`Request failed (${response.status})`)
  const data = await response.json()
  const results = Array.isArray(data.results) ? data.results : []

  try {
    sessionStorage.setItem(cacheKey, JSON.stringify({ time: Date.now(), data: results }))
  } catch { /* ignore quota errors */ }

  return results
}

/**
 * Smart multi-variant search:
 * 1. Run the original query
 * 2. If < 6 good results, run up to 2 variant/alias queries
 * 3. Dedupe, rank, and return top results
 *
 * Never more than 3 RAWG requests per search.
 * category: 'All' | 'PC' | 'PlayStation' | 'Xbox'
 */
export async function searchGamesMulti(rawQuery, category = 'All', signal) {
  const norm = normalizeQuery(rawQuery)
  if (!norm || norm.length < 2) return []

  // Primary: ITAD-backed search (returns every edition, bundle, DLC, and per-store prices)
  try {
    const itadResults = await fetchItadSearch(norm, { limit: 20, signal })
    return await enrichItadResultsWithRawg(itadResults, norm, category, signal)
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    if (!rawgKey) throw err
  }

  let allResults = []
  let requestCount = 0

  // 1. Original query
  const primary = await rawgSearch(norm, category, signal)
  requestCount++
  allResults.push(...primary)

  // Count "good" results (has image and decent added count)
  const goodCount = primary.filter(
    (g) => g.background_image && (g.added || 0) > 30
  ).length

  // 2. Only run extra queries if primary didn't give enough good results
  if (goodCount < 6 && requestCount < 3) {
    const extraQueries = new Set()

    // Alias expansion
    const alias = expandAlias(norm)
    if (alias && alias !== norm) extraQueries.add(alias)

    // Hyphen / spacing / numeral variants
    const variants = generateVariants(norm)
    for (const v of variants) {
      if (v !== norm && v !== alias) {
        extraQueries.add(v)
      }
    }

    // Run up to 2 more queries
    const extras = [...extraQueries].slice(0, 3 - requestCount)
    const extraResults = await Promise.all(
      extras.map((q) => rawgSearch(q, category, signal, true).catch(() => []))
    )
    requestCount += extras.length
    for (const batch of extraResults) {
      allResults.push(...batch)
    }
  }

  // 3. Dedupe and rank
  return rankAndFilter(dedupeGames(allResults), norm)
}

export async function fetchGamingNews() {
  try {
    const data = await loadSnapshot('gaming-news')
    if (!Array.isArray(data.articles)) throw new Error('News snapshot is invalid')
    try {
      sessionStorage.setItem(
        'wishradar_gaming_news',
        JSON.stringify({ time: Date.now(), data })
      )
    } catch {
      // Keep the fetched snapshot available even if browser storage is blocked.
    }
    return data
  } catch {
    return { articles: [] }
  }
}
