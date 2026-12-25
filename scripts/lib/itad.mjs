import fs from 'node:fs'
import path from 'node:path'
import {
  assignTier,
  calculateDealScore,
  isMajorPublisher,
  MIN_DISCOUNT_PERCENT,
  MIN_REGULAR_PRICE_INR,
  QUALITY_THRESHOLDS,
} from './dealTiersConfig.mjs'
import {
  isAddonOrDlcTitle,
  normalizeTitleAndEdition,
} from '../../src/lib/titleMatch.js'

export const ITAD_BASE_URL = 'https://api.isthereanydeal.com'
export const USER_AGENT = 'WishRadar/1.0 (free portfolio project)'
export const DEFAULT_COUNTRY = 'IN'
export const DEFAULT_CURRENCY = 'INR'
export const REQUEST_TIMEOUT_MS = 15000
export const MAX_RETRIES = 2
export const MAX_REQUESTS_PER_RUN = 75
export const REQUEST_DELAY_MS = 150

import {
  TIER_1_SHOPS,
  TIER_1_SHOP_IDS,
  getIndiaStoreMeta,
} from '../../src/lib/indiaStores.js'

export const SHOP_ALLOWLIST = TIER_1_SHOPS

export const SHOP_ALLOWLIST_IDS = TIER_1_SHOP_IDS
export const MAX_PRICES_BATCH_SIZE = 200

// High-profile titles from RAWG popular games and major releases
export const FLAGSHIP_POPULAR_GAMES = [
  'The Witcher 3: Wild Hunt',
  'Cyberpunk 2077',
  'Red Dead Redemption 2',
  'Grand Theft Auto V',
  'Elden Ring',
  'Hogwarts Legacy',
  'Baldur\'s Gate 3',
  'God of War',
  'Marvel\'s Spider-Man Remastered',
  'Alan Wake 2',
  'Stray',
  'Detroit: Become Human',
  'Outer Wilds',
  'Hades',
  'Hades II',
  'Hollow Knight',
  'Dead Cells',
  'Forza Horizon 5',
  'Starfield',
  'Resident Evil 4',
  'Sekiro: Shadows Die Twice',
  'Monster Hunter: World',
  'Death Stranding',
  'Horizon Zero Dawn',
  'Ghost of Tsushima DIRECTOR\'S CUT',
]

function sanitizeErrorMessage(message, apiKey) {
  let clean = String(message || 'Unknown error')
  if (apiKey && typeof apiKey === 'string' && apiKey.length >= 4) {
    clean = clean.split(apiKey).join('[REDACTED]')
  }
  return clean.replace(/(?:ITAD-API-Key|api[_-]?key|key)=[^\s&"']+/gi, '[REDACTED]')
}

function parseRetryAfterMs(headerValue) {
  if (!headerValue) return 1000
  const seconds = Number(headerValue)
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.max(seconds * 1000, 200), 30000)
  }
  const dateMs = Date.parse(headerValue)
  if (Number.isFinite(dateMs)) {
    return Math.min(Math.max(dateMs - Date.now(), 200), 30000)
  }
  return 1000
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function createItadClient({
  apiKey = process.env.ITAD_API_KEY,
  fetchImpl = fetch,
  sleep = defaultSleep,
  maxRequests = MAX_REQUESTS_PER_RUN,
  delayMs = REQUEST_DELAY_MS,
  timeoutMs = REQUEST_TIMEOUT_MS,
} = {}) {
  let requestsUsed = 0

  async function request(pathUrl, { method = 'GET', params = {}, body = undefined } = {}) {
    if (!apiKey || !String(apiKey).trim()) {
      throw new Error('ITAD_API_KEY is missing')
    }
    const cleanKey = String(apiKey).trim()

    const url = new URL(pathUrl, ITAD_BASE_URL)
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v))
      }
    }

    let lastError
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      if (requestsUsed >= maxRequests) {
        throw new Error(`ITAD request budget exceeded (${maxRequests})`)
      }
      if (requestsUsed > 0 && delayMs > 0) {
        await sleep(delayMs)
      }

      requestsUsed++
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)

      try {
        const headers = {
          'User-Agent': USER_AGENT,
          'ITAD-API-Key': cleanKey,
          Accept: 'application/json',
        }
        if (body !== undefined) {
          headers['Content-Type'] = 'application/json'
        }

        const response = await fetchImpl(url.toString(), {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
          signal: controller.signal,
        })
        clearTimeout(timer)

        if (response.status === 429) {
          if (attempt < MAX_RETRIES) {
            const waitMs = parseRetryAfterMs(response.headers?.get?.('Retry-After'))
            await sleep(waitMs)
            continue
          }
          throw new Error(`ITAD rate limited (429) on ${url.pathname}`)
        }

        if (!response.ok) {
          throw new Error(`ITAD request failed (${response.status}) on ${url.pathname}`)
        }

        return await response.json()
      } catch (error) {
        clearTimeout(timer)
        lastError = new Error(sanitizeErrorMessage(error?.message || error, cleanKey))
        // Do not retry 400 or 404 client errors
        const errMsg = error?.message || ''
        if (errMsg.includes('(404)') || errMsg.includes('(400)')) {
          break
        }
        if (attempt < MAX_RETRIES) {
          await sleep(500 * (attempt + 1))
          continue
        }
      }
    }

    throw lastError || new Error(`ITAD request failed on ${url.pathname}`)
  }

  return {
    getRequestsUsed: () => requestsUsed,

    fetchDeals({
      shopId,
      country = DEFAULT_COUNTRY,
      limit = 200,
      offset = 0,
      sort = '-trending',
      nondeals = false,
      filter,
    } = {}) {
      return request('/deals/v2', {
        params: {
          country,
          limit,
          offset,
          sort,
          shops: shopId,
          nondeals: nondeals ? 'true' : 'false',
          filter: filter ? (typeof filter === 'string' ? filter : JSON.stringify(filter)) : undefined,
        },
      })
    },

    fetchPrices(gameIds = [], shopIds = SHOP_ALLOWLIST.map((s) => s.id), country = DEFAULT_COUNTRY) {
      return request('/games/prices/v3', {
        method: 'POST',
        params: {
          country,
          shops: Array.isArray(shopIds) ? shopIds.join(',') : shopIds,
        },
        body: gameIds,
      })
    },

    fetchGameInfo(gameId) {
      return request('/games/info/v2', {
        params: { id: gameId },
      })
    },

    fetchMostWaitlisted(limit = 200) {
      return request('/stats/most-waitlisted/v1', {
        params: { limit },
      })
    },

    fetchMostCollected(limit = 200) {
      return request('/stats/most-collected/v1', {
        params: { limit },
      })
    },

    lookupGame({ title, appid } = {}) {
      return request('/games/lookup/v1', {
        params: { title, appid },
      })
    },

    searchGames(title, results = 10) {
      return request('/games/search/v1', {
        params: { title, results },
      })
    },

    lookupShopGameIds(gameIds = [], shopId = 61) {
      return request(`/lookup/shop/${shopId}/id/v1`, {
        method: 'POST',
        body: gameIds,
      })
    },
  }
}

export function normalizeForStrictMatch(title = '') {
  const { base, baseNoYear, edition } = normalizeTitleAndEdition(title)
  const words = base ? base.split(' ') : []
  return { base, baseNoYear, edition, words }
}

export function strictMatchScore(queryTitle, candidateTitle, candidateType = 'game') {
  const isCandidateDlc =
    String(candidateType || '').toLowerCase() === 'dlc' || isAddonOrDlcTitle(candidateTitle)
  if (isCandidateDlc && !isAddonOrDlcTitle(queryTitle)) {
    return 0
  }

  const q = normalizeForStrictMatch(queryTitle)
  const c = normalizeForStrictMatch(candidateTitle)
  if (!q.base || !c.base) return 0
  if (q.edition !== c.edition) return 0

  if (q.base === c.base) return 3
  if (q.baseNoYear && c.baseNoYear && q.baseNoYear === c.baseNoYear) return 2
  return 0
}

export async function resolveItadId(client, title, steamAppId = null) {
  if (!client || (!title && !steamAppId)) return null
  const cleanQuery = title ? String(title).trim() : ''
  const queryWantsDlc = isAddonOrDlcTitle(cleanQuery)

  if (steamAppId) {
    try {
      const byAppId = await client.lookupGame({ appid: steamAppId })
      if (byAppId?.found && byAppId?.game?.id) {
        const isDlc =
          String(byAppId.game.type || '').toLowerCase() === 'dlc' ||
          isAddonOrDlcTitle(byAppId.game.title || '')
        if (!isDlc || queryWantsDlc) {
          return byAppId.game.id
        }
      }
    } catch {
      // Fall through to title lookup
    }
  }

  if (!cleanQuery) return null

  try {
    const exact = await client.lookupGame({ title: cleanQuery })
    if (exact?.found && exact?.game?.id) {
      if (
        exact.game.title &&
        strictMatchScore(cleanQuery, exact.game.title, exact.game.type || 'game') > 0
      ) {
        return exact.game.id
      }
    }
  } catch {
    // Fall through to search
  }

  try {
    const results = await client.searchGames(cleanQuery, 10)
    if (!Array.isArray(results) || results.length === 0) return null

    let bestCandidate = null
    let bestScore = 0
    for (const candidate of results) {
      if (!candidate?.id || !candidate?.title) continue
      const candidateType = String(candidate.type || 'game').toLowerCase()
      if (candidateType !== 'game' && !queryWantsDlc) continue
      const score = strictMatchScore(cleanQuery, candidate.title, candidateType)
      if (score > bestScore) {
        bestScore = score
        bestCandidate = candidate
      }
    }
    return bestCandidate ? bestCandidate.id : null
  } catch {
    return null
  }
}

export async function fetchPrices(client, ids = [], shopIds = SHOP_ALLOWLIST.map((s) => s.id)) {
  if (!client || !Array.isArray(ids) || ids.length === 0) return []
  const uniqueIds = [...new Set(ids.filter(Boolean))]
  const allEntries = []

  for (let i = 0; i < uniqueIds.length; i += MAX_PRICES_BATCH_SIZE) {
    const batch = uniqueIds.slice(i, i + MAX_PRICES_BATCH_SIZE)
    const response = await client.fetchPrices(batch, shopIds, DEFAULT_COUNTRY)
    if (Array.isArray(response)) {
      allEntries.push(...response)
    }
  }

  return allEntries
}

export function bestDeal(priceEntry) {
  if (!priceEntry || !Array.isArray(priceEntry.deals) || priceEntry.deals.length === 0) {
    return null
  }

  const allowedDeals = priceEntry.deals.filter(
    (d) => d && d.shop && getIndiaStoreMeta(d.shop.id, d.shop.name).bestEligible
  )
  if (allowedDeals.length === 0) return null

  const sorted = [...allowedDeals].sort((a, b) => {
    const priceA = Number(a?.price?.amount ?? Infinity)
    const priceB = Number(b?.price?.amount ?? Infinity)
    if (priceA !== priceB) return priceA - priceB
    return Number(b?.cut ?? 0) - Number(a?.cut ?? 0)
  })

  const best = sorted[0]
  const bestMeta = getIndiaStoreMeta(best.shop?.id, best.shop?.name)
  const historyAll = priceEntry.historyLow?.all?.amount ?? priceEntry.historyLow?.amount ?? null
  const historyY1 = priceEntry.historyLow?.y1?.amount ?? null
  const historyM3 = priceEntry.historyLow?.m3?.amount ?? null

  let expiryIso = null
  if (best.expiry) {
    const ms = Date.parse(best.expiry)
    if (Number.isFinite(ms)) expiryIso = new Date(ms).toISOString()
  }

  const priceVal = Number(best.price?.amount ?? 0)
  const regularVal = Number(best.regular?.amount ?? 0)
  const historyLowVal = historyAll != null ? Number(historyAll) : null

  return {
    itadId: priceEntry.id || '',
    store: best.shop?.name || '',
    storeId: best.shop?.id ?? null,
    tier: bestMeta.tier,
    isApproximate: bestMeta.isApproximate,
    price: priceVal,
    regular: regularVal,
    cut: Number(best.cut ?? 0),
    currency: best.price?.currency || DEFAULT_CURRENCY,
    expiry: expiryIso,
    url: best.url || '',
    historyLow: historyLowVal,
    historyLow1y: historyY1 != null ? Number(historyY1) : null,
    historyLow3m: historyM3 != null ? Number(historyM3) : null,
    isLowestEver: historyLowVal !== null && priceVal <= historyLowVal,
  }
}

export function shouldAlert({ price, regular: _regular, cut, historyLow, sensitivity = 'good' } = {}) {
  const p = Number(price)
  const c = Number(cut ?? 0)
  const h = historyLow != null && Number.isFinite(Number(historyLow)) ? Number(historyLow) : null

  if (!Number.isFinite(p)) return false
  if (p === 0 || c >= 100) return true
  if (c < 15) return false

  if (sensitivity === 'any') {
    return c >= 25
  }
  if (sensitivity === 'great') {
    return c >= 50 || (h !== null && h > 0 && p <= h)
  }

  if (h !== null && h > 0) {
    return c >= 25 && p <= h * 1.1
  }
  return c >= 40
}

export function extractSteamAppId(rawShopId) {
  if (!rawShopId) return null
  const values = Array.isArray(rawShopId) ? rawShopId : [rawShopId]
  for (const value of values) {
    if (typeof value !== 'string') continue
    const match = value.match(/app\/(\d+)/i)
    if (match) return match[1]
  }
  return null
}

/**
 * Builds verified direct links and optional secondary Steam links.
 */
export function buildStoreLinks({ shopId, shopName = '', title = '', rawUrl = '', steamAppId = null } = {}) {
  let directUrl = rawUrl || ''
  let steamUrl = null

  if (steamAppId) {
    steamUrl = `https://store.steampowered.com/app/${steamAppId}`
  }

  const sId = Number(shopId)
  if (sId === 61 || shopName === 'Steam') {
    directUrl = steamUrl || rawUrl || ''
  } else if (sId === 52 || shopName === 'EA Store') {
    const isGenericEaHome = !rawUrl || /^https?:\/\/(?:www\.)?ea\.com\/?$/i.test(rawUrl.trim())
    directUrl = isGenericEaHome
      ? `https://www.ea.com/games/library/pc-games?search=${encodeURIComponent(title)}`
      : rawUrl
  } else if (sId === 48 || shopName === 'Microsoft Store') {
    // ITAD Microsoft Store links redirect directly to product page
    directUrl = rawUrl || `https://www.xbox.com/en-IN/search?q=${encodeURIComponent(title)}`
  } else if (sId === 16 || shopName === 'Epic Game Store') {
    directUrl = rawUrl || ''
  }

  return { directUrl, steamUrl }
}

export function normalizeDeal(item, { fetchedAt = new Date().toISOString(), steamAppId = null } = {}) {
  const deal = item?.deal || {}
  const assets = item?.assets || {}
  const priceAmount = Number(deal?.price?.amount ?? 0)
  const regularAmount = Number(deal?.regular?.amount ?? 0)
  const historyLowAmount = deal?.historyLow?.amount != null ? Number(deal.historyLow.amount) : null

  let expiryIso = null
  if (deal?.expiry) {
    const ms = Date.parse(deal.expiry)
    if (Number.isFinite(ms)) expiryIso = new Date(ms).toISOString()
  }

  let worth = null
  if (regularAmount > 0) {
    worth = {
      amount: regularAmount,
      currency: deal?.price?.currency || DEFAULT_CURRENCY,
      source: deal?.shop?.name || 'ITAD',
    }
  }

  const shopId = deal?.shop?.id ?? null
  const shopName = deal?.shop?.name || ''
  const title = item?.title || ''
  const finalSteamAppId = steamAppId || extractSteamAppId(deal?.shop?.id)

  const { directUrl, steamUrl } = buildStoreLinks({
    shopId,
    shopName,
    title,
    rawUrl: deal?.url || '',
    steamAppId: finalSteamAppId,
  })

  return {
    itadId: item?.id || '',
    slug: item?.slug || '',
    title,
    type: item?.type || '',
    image: assets.banner600 || assets.banner400 || assets.boxart || null,
    shop: {
      id: shopId,
      name: shopName,
    },
    price: priceAmount,
    regular: regularAmount,
    regularPrice: regularAmount,
    cut: Number(deal?.cut ?? 0),
    currency: deal?.price?.currency || DEFAULT_CURRENCY,
    worth,
    historyLow: historyLowAmount,
    historyLow1y: deal?.historyLow_1y?.amount != null ? Number(deal.historyLow_1y.amount) : null,
    historyLow3m: deal?.historyLow_3m?.amount != null ? Number(deal.historyLow_3m.amount) : null,
    isLowestEver: historyLowAmount !== null && priceAmount <= historyLowAmount,
    isNewLow: deal?.flag === 'N' || deal?.flag === 'H',
    expiry: expiryIso,
    url: directUrl || deal?.url || '',
    directUrl,
    steamUrl,
    platforms: Array.isArray(deal?.platforms) ? deal.platforms : [],
    steamAppId: finalSteamAppId || null,
    fetchedAt,
  }
}

/**
 * Loads JSON cache safely from public/data
 */
function loadJsonCache(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8')
      return JSON.parse(raw)
    }
  } catch {
    // Ignore error
  }
  return null
}

function saveJsonCache(filePath, data) {
  try {
    const dir = path.dirname(filePath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  } catch (err) {
    console.warn(`Could not save cache to ${filePath}: ${err.message}`)
  }
}

/**
 * Phase 2 & 3: Quality filter, tier assignment, scoring, and deduplication
 */
export function processItadDeals(
  rawItems = [],
  {
    fetchedAt = new Date().toISOString(),
    nowMs = Date.now(),
    metadataCache = {},
    popularityMap = {},
    targetDealCount = 350,
  } = {}
) {
  const normalized = rawItems
    .filter((item) => item && item.type === 'game' && item.id && item.title && item.deal)
    .map((item) => normalizeDeal(item, { fetchedAt }))

  // Deduplicate per store: keep lowest price for each (itadId, shopId)
  const bestByStoreAndGame = new Map()
  for (const deal of normalized) {
    const key = `${deal.itadId}:${deal.shop?.id}`
    const existing = bestByStoreAndGame.get(key)
    if (!existing || deal.price < existing.price || (deal.price === existing.price && deal.cut > existing.cut)) {
      bestByStoreAndGame.set(key, deal)
    }
  }

  const allDeals = [...bestByStoreAndGame.values()]

  // Free deals (100% cut or price 0)
  const free = allDeals
    .filter((d) => (d.price === 0 || d.cut >= 100) && (!d.expiry || Date.parse(d.expiry) > nowMs))
    .sort((a, b) => a.title.localeCompare(b.title))

  // Paid candidate deals with minimum discount and price floor
  const candidates = allDeals.filter((d) => {
    if (d.price <= 0) return false
    if (d.cut < MIN_DISCOUNT_PERCENT) return false
    // Filter out shovelware / sub-200 INR asset flips unless heavily discounted popular game
    if (d.regular < MIN_REGULAR_PRICE_INR) return false
    if (d.expiry && Date.parse(d.expiry) <= nowMs) return false

    // EA Store shovelware filter: Drop sub-₹400 titles (ancient hidden object / casual PopCap games)
    // unless they have significant reviews or top popularity
    if (d.shop?.id === 52 || d.shop?.name === 'EA Store') {
      const meta = metadataCache[d.itadId] || {}
      const pop = popularityMap[d.itadId] || {}
      const popRank = pop.rank ?? meta.popularityRank ?? 99999
      const reviewCount = meta.reviewCount ?? 0
      if (d.regular < 400 && reviewCount < 1000 && popRank > 1000) {
        return false
      }
    }

    return true
  })

  // Enrich each candidate with cached metadata, popularity, tier, and score
  const enrichedCandidates = candidates.map((deal) => {
    const meta = metadataCache[deal.itadId] || {}
    const pop = popularityMap[deal.itadId] || {}

    const steamAppId = deal.steamAppId || meta.steamAppId || null
    const tags = meta.tags || []
    const publishers = meta.publishers || []
    const developers = meta.developers || []
    const releaseDate = meta.releaseDate || null

    const reviewPercent = meta.reviewPercent ?? null
    const reviewCount = meta.reviewCount ?? 0
    const metacritic = meta.metacritic ?? null
    const opencritic = meta.opencritic ?? null
    const popularityRank = pop.rank ?? meta.popularityRank ?? null

    const tier = assignTier({
      itadId: deal.itadId,
      title: deal.title,
      publishers,
      tags,
      regularPrice: deal.regular,
    })

    const score = calculateDealScore({
      reviewPercent,
      reviewCount,
      metacritic,
      opencritic,
      popularityRank,
      cut: deal.cut,
      isLowestEver: deal.isLowestEver,
    })

    const { directUrl, steamUrl } = buildStoreLinks({
      shopId: deal.shop?.id,
      shopName: deal.shop?.name,
      title: deal.title,
      rawUrl: deal.url,
      steamAppId,
    })

    return {
      ...deal,
      image: deal.image || meta.image || null,
      steamAppId,
      tags,
      publishers,
      developers,
      releaseDate,
      reviewPercent,
      reviewCount,
      metacritic,
      opencritic,
      popularityRank,
      tier,
      score,
      directUrl,
      steamUrl,
      url: directUrl || deal.url,
    }
  })

  // Deduplicate across stores for main feed, keeping the best price deal while listing other shops
  const groupedByGame = new Map()
  for (const deal of enrichedCandidates) {
    if (!groupedByGame.has(deal.itadId)) {
      groupedByGame.set(deal.itadId, [])
    }
    groupedByGame.get(deal.itadId).push(deal)
  }

  const primaryDeals = []
  for (const storeDeals of groupedByGame.values()) {
    // Sort store offers: lowest price first, then highest cut
    storeDeals.sort((a, b) => a.price - b.price || b.cut - a.cut)
    const primary = storeDeals[0]
    const otherShops = storeDeals.slice(1).map((d) => ({
      shop: d.shop,
      price: d.price,
      regular: d.regular,
      cut: d.cut,
      url: d.directUrl || d.url,
      isLowestEver: d.isLowestEver,
    }))
    primaryDeals.push({ ...primary, otherShops })
  }

  // Quality Filter (Named Constants from dealTiersConfig)
  const qualityPassed = primaryDeals.filter((deal) => {
    const hasReviews = deal.reviewPercent != null && deal.reviewCount > 0
    if (hasReviews) {
      const meetsSteamReviews =
        deal.reviewPercent >= QUALITY_THRESHOLDS.MIN_REVIEW_PERCENT &&
        deal.reviewCount >= QUALITY_THRESHOLDS.MIN_REVIEW_COUNT
      const meetsCritics =
        (deal.metacritic && deal.metacritic >= QUALITY_THRESHOLDS.MIN_METACRITIC) ||
        (deal.opencritic && deal.opencritic >= QUALITY_THRESHOLDS.MIN_OPENCRITIC)
      return meetsSteamReviews || meetsCritics
    }

    // For non-Steam exclusives or unreviewed games:
    // Admit if major publisher, high popularity rank, or deep discount
    const isMajor = isMajorPublisher(deal.publishers)
    const isPopular = deal.popularityRank != null && deal.popularityRank <= 1500
    const isDeepDiscount = deal.cut >= 50
    return isMajor || isPopular || isDeepDiscount
  })

  // Store representation guarantee: ensure Epic, EA, and Microsoft have reserved slots
  const storeBuckets = {
    'Steam': [],
    'Epic Game Store': [],
    'EA Store': [],
    'Microsoft Store': [],
    'Other': [],
  }

  for (const deal of qualityPassed) {
    const sName = deal.shop?.name || 'Other'
    if (storeBuckets[sName]) {
      storeBuckets[sName].push(deal)
    } else {
      storeBuckets['Other'].push(deal)
    }
  }

  // Sort each store bucket by score descending
  for (const key of Object.keys(storeBuckets)) {
    storeBuckets[key].sort((a, b) => b.score - a.score || b.cut - a.cut)
  }

  // Reserve top 25 deals per non-Steam store if available
  const reserved = new Set()
  const reservedDeals = []
  for (const storeName of ['Epic Game Store', 'EA Store', 'Microsoft Store']) {
    const topFromStore = storeBuckets[storeName].slice(0, 25)
    for (const d of topFromStore) {
      if (!reserved.has(d.itadId)) {
        reserved.add(d.itadId)
        reservedDeals.push(d)
      }
    }
  }

  // Remaining candidates sorted by score
  const remaining = qualityPassed
    .filter((d) => !reserved.has(d.itadId))
    .sort((a, b) => b.score - a.score || b.cut - a.cut)

  const merged = [...reservedDeals, ...remaining].sort((a, b) => b.score - a.score || b.cut - a.cut)
  const deals = merged.slice(0, targetDealCount)

  // Mark topPick: top 4 per tier
  const tierCounts = { AAA: 0, AA: 0, Indie: 0 }
  for (const deal of deals) {
    if (deal.tier && tierCounts[deal.tier] !== undefined && tierCounts[deal.tier] < 4) {
      deal.topPick = true
      tierCounts[deal.tier]++
    } else {
      deal.topPick = false
    }
  }

  // Summary statistics block
  const summary = {
    totalDeals: deals.length,
    byStore: {},
    byTier: { AAA: 0, AA: 0, Indie: 0 },
    byDiscount: { '<25%': 0, '25-49%': 0, '50-74%': 0, '75-89%': 0, '90%+': 0 },
    withReviewsCount: 0,
    lowestEverCount: 0,
  }

  for (const d of deals) {
    const store = d.shop?.name || 'Unknown'
    summary.byStore[store] = (summary.byStore[store] || 0) + 1

    if (d.tier && summary.byTier[d.tier] !== undefined) {
      summary.byTier[d.tier]++
    }

    const c = d.cut
    if (c < 25) summary.byDiscount['<25%']++
    else if (c < 50) summary.byDiscount['25-49%']++
    else if (c < 75) summary.byDiscount['50-74%']++
    else if (c < 90) summary.byDiscount['75-89%']++
    else summary.byDiscount['90%+']++

    if (d.reviewPercent != null) summary.withReviewsCount++
    if (d.isLowestEver) summary.lowestEverCount++
  }

  summary.reviewCoveragePercent = summary.totalDeals > 0
    ? Number(((summary.withReviewsCount / summary.totalDeals) * 100).toFixed(1))
    : 0

  return { deals, free, summary }
}

/**
 * Phase 4: Fetch and merge flagship popular games with active discounts
 */
async function mergeFlagshipPopularGames(client, deals = [], metadataCache = {}, fetchedAt = new Date().toISOString()) {
  const existingIds = new Set(deals.map((d) => d.itadId))
  const resolvedIds = []

  // Collect target popular titles: start with dynamic RAWG top games if key available, fallback to FLAGSHIP_POPULAR_GAMES
  const titlesToMerge = [...FLAGSHIP_POPULAR_GAMES]
  const rawgApiKey = (process.env.RAWG_API_KEY || process.env.VITE_RAWG_API_KEY || '').trim()
  if (rawgApiKey) {
    try {
      const rawgUrl = `https://api.rawg.io/api/games?key=${encodeURIComponent(rawgApiKey)}&ordering=-added&page_size=20&exclude_additions=true`
      const res = await fetch(rawgUrl, { headers: { 'User-Agent': USER_AGENT } })
      if (res.ok) {
        const data = await res.json()
        const dynamicTitles = Array.isArray(data?.results) ? data.results.map((g) => g.name).filter(Boolean) : []
        for (const t of dynamicTitles) {
          if (!titlesToMerge.some((existing) => existing.toLowerCase() === t.toLowerCase())) {
            titlesToMerge.push(t)
          }
        }
      }
    } catch {
      // Ignore RAWG fetch failure; FLAGSHIP_POPULAR_GAMES remains active
    }
  }

  for (const title of titlesToMerge) {
    // Check if ID is cached in metadataCache
    let itadId = null
    for (const [id, meta] of Object.entries(metadataCache)) {
      if (meta.title && meta.title.toLowerCase() === title.toLowerCase()) {
        itadId = id
        break
      }
    }

    if (!itadId && client.getRequestsUsed() < MAX_REQUESTS_PER_RUN - 5) {
      try {
        itadId = await resolveItadId(client, title)
      } catch {
        // Skip
      }
    }

    if (itadId) resolvedIds.push({ title, itadId })
  }

  const idsToLookup = resolvedIds
    .filter((r) => !existingIds.has(r.itadId))
    .map((r) => r.itadId)

  if (idsToLookup.length === 0 || client.getRequestsUsed() >= MAX_REQUESTS_PER_RUN - 2) {
    return deals
  }

  try {
    const priceEntries = await fetchPrices(client, idsToLookup)
    const newItems = []

    for (const entry of priceEntries) {
      const best = bestDeal(entry)
      if (best && best.cut >= 15) {
        const meta = metadataCache[entry.id] || {}
        const rawItem = {
          id: entry.id,
          slug: meta.slug || entry.id,
          title: meta.title || 'Game',
          type: 'game',
          assets: meta.assets || {},
          deal: {
            price: { amount: best.price, currency: best.currency },
            regular: { amount: best.regular, currency: best.currency },
            cut: best.cut,
            shop: { id: best.storeId, name: best.store },
            expiry: best.expiry,
            url: best.url,
            historyLow: best.historyLow ? { amount: best.historyLow } : null,
          },
        }
        newItems.push(normalizeDeal(rawItem, { fetchedAt, steamAppId: meta.steamAppId }))
      }
    }

    if (newItems.length > 0) {
      return [...deals, ...newItems]
    }
  } catch (error) {
    console.warn(`Popular games merge skipped: ${error.message}`)
  }

  return deals
}

/**
 * Main Snapshot Collector (Phases 1-5)
 */
export async function collectItadSnapshot({
  apiKey = process.env.ITAD_API_KEY,
  fetchImpl = fetch,
  sleep = defaultSleep,
  shops = SHOP_ALLOWLIST,
  now = new Date(),
  dataPath = path.resolve(process.cwd(), 'public/data'),
} = {}) {
  const client = createItadClient({ apiKey, fetchImpl, sleep })
  const fetchedAt = now.toISOString()
  const nowMs = now.getTime()

  const metaCachePath = path.join(dataPath, 'game-meta.json')
  const popCachePath = path.join(dataPath, 'itad-popularity.json')

  const metadataCache = loadJsonCache(metaCachePath) || {}
  const popularityCache = loadJsonCache(popCachePath) || {}

  // 1. Refresh Popularity Data if missing or > 24 hours old
  const popCacheAgeHours = popularityCache?.fetchedAt
    ? (nowMs - Date.parse(popularityCache.fetchedAt)) / (1000 * 60 * 60)
    : 999

  let popularityMap = popularityCache?.data || {}

  if (popCacheAgeHours > 24 && client.getRequestsUsed() < MAX_REQUESTS_PER_RUN - 10) {
    try {
      const [waitlistData, collectedData] = await Promise.allSettled([
        client.fetchMostWaitlisted(200),
        client.fetchMostCollected(200),
      ])

      const newPopMap = {}
      if (waitlistData.status === 'fulfilled' && Array.isArray(waitlistData.value)) {
        waitlistData.value.forEach((item, idx) => {
          if (item?.id) {
            newPopMap[item.id] = {
              rank: item.position ?? idx + 1,
              waitlistRank: item.position ?? idx + 1,
              waitlistCount: item.count ?? 0,
            }
          }
        })
      }

      if (collectedData.status === 'fulfilled' && Array.isArray(collectedData.value)) {
        collectedData.value.forEach((item, idx) => {
          if (item?.id) {
            newPopMap[item.id] = {
              ...(newPopMap[item.id] || {}),
              collectedRank: item.position ?? idx + 1,
              collectedCount: item.count ?? 0,
            }
          }
        })
      }

      popularityMap = newPopMap
      saveJsonCache(popCachePath, {
        fetchedAt,
        data: popularityMap,
      })
    } catch (err) {
      console.warn(`Popularity cache fetch skipped: ${err.message}`)
    }
  }

  // 2. Phase 1: Broad Candidate Fetch across all 4 shops
  const perShopCounts = {}
  const emptyShops = []
  const allRawItems = []

  // Define multi-sort query targets per shop to get a balanced catalog
  const queries = [
    // Steam (shop 61): trending + hot
    { shopId: 61, shopName: 'Steam', sort: '-trending', offset: 0, limit: 200 },
    { shopId: 61, shopName: 'Steam', sort: '-trending', offset: 200, limit: 200 },
    { shopId: 61, shopName: 'Steam', sort: '-hot', offset: 0, limit: 200 },

    // Epic Game Store (shop 16): trending + hot
    { shopId: 16, shopName: 'Epic Game Store', sort: '-trending', offset: 0, limit: 200 },
    { shopId: 16, shopName: 'Epic Game Store', sort: '-hot', offset: 0, limit: 200 },

    // EA Store (shop 52): trending + cut
    { shopId: 52, shopName: 'EA Store', sort: '-trending', offset: 0, limit: 200 },
    { shopId: 52, shopName: 'EA Store', sort: '-cut', offset: 0, limit: 200 },

    // Microsoft Store (shop 48): trending + hot
    { shopId: 48, shopName: 'Microsoft Store', sort: '-trending', offset: 0, limit: 200 },
    { shopId: 48, shopName: 'Microsoft Store', sort: '-hot', offset: 0, limit: 200 },
  ]

  for (const q of queries) {
    if (client.getRequestsUsed() >= MAX_REQUESTS_PER_RUN - 40) break
    try {
      const data = await client.fetchDeals({
        shopId: q.shopId,
        country: DEFAULT_COUNTRY,
        limit: q.limit,
        offset: q.offset,
        sort: q.sort,
        nondeals: false,
      })
      const list = Array.isArray(data?.list) ? data.list : []
      perShopCounts[q.shopName] = (perShopCounts[q.shopName] || 0) + list.length
      allRawItems.push(...list)
    } catch (error) {
      console.warn(`ITAD fetch deals failed (${q.shopName} ${q.sort}): ${error.message}`)
    }
  }

  for (const s of shops) {
    if (!perShopCounts[s.name]) {
      emptyShops.push(s.name)
    }
  }

  // 3. Phase 2: Game Metadata Cache refresh for candidate games
  // Prioritize games that are most likely to appear in the final feed:
  // Sort candidate items by popularity / discount so top candidates get reviewed first.
  const candidateScores = new Map()
  for (const item of allRawItems) {
    if (!item?.id || item.type !== 'game') continue
    const pop = popularityMap[item.id] || {}
    const popRank = pop.rank || 99999
    const cut = Number(item.deal?.cut || 0)
    // Score candidate: lower popRank + higher cut = higher priority
    const priority = (100000 - popRank) + cut * 10
    const prev = candidateScores.get(item.id) || 0
    if (priority > prev) candidateScores.set(item.id, priority)
  }

  const uniqueCandidateIds = [...candidateScores.keys()].sort(
    (a, b) => (candidateScores.get(b) || 0) - (candidateScores.get(a) || 0)
  )

  // Identify games needing metadata lookup (not cached or > 30 days old)
  // For games checked previously that had no reviews, only re-check after 60 days
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000
  const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000

  const idsNeedingMeta = uniqueCandidateIds.filter((id) => {
    const cached = metadataCache[id]
    if (!cached || !cached.fetchedAt) return true
    const age = nowMs - Date.parse(cached.fetchedAt)
    // If it was checked and has null reviewPercent (no review data on ITAD), wait 60 days before retry
    if (cached.reviewPercent === null && cached.checkedAt) {
      return age > SIXTY_DAYS_MS
    }
    return age > THIRTY_DAYS_MS
  })

  // Budget up to 50 game info requests per run (within 75 total requests limit)
  const metaFetchBudget = Math.min(idsNeedingMeta.length, 50)
  for (let i = 0; i < metaFetchBudget; i++) {
    if (client.getRequestsUsed() >= MAX_REQUESTS_PER_RUN - 5) break
    const gameId = idsNeedingMeta[i]
    try {
      const info = await client.fetchGameInfo(gameId)
      if (info && info.id) {
        // Extract reviews
        const reviews = Array.isArray(info.reviews) ? info.reviews : []
        const steamRev = reviews.find((r) => r.source === 'Steam')
        const metaRev = reviews.find((r) => r.source === 'Metascore')
        const openRev = reviews.find((r) => r.source === 'OpenCritic')

        metadataCache[gameId] = {
          title: info.title || '',
          slug: info.slug || '',
          tags: Array.isArray(info.tags) ? info.tags : [],
          publishers: Array.isArray(info.publishers) ? info.publishers.map((p) => p.name || p) : [],
          developers: Array.isArray(info.developers) ? info.developers.map((d) => d.name || d) : [],
          releaseDate: info.releaseDate || null,
          steamAppId: info.appid ? String(info.appid) : null,
          reviewPercent: steamRev?.score ?? null,
          reviewCount: steamRev?.count ?? 0,
          metacritic: metaRev?.score ?? null,
          opencritic: openRev?.score ?? null,
          popularityRank: info.stats?.rank ?? null,
          assets: info.assets || {},
          fetchedAt,
          checkedAt: fetchedAt,
        }
      } else {
        // Mark checked to prevent re-querying every run
        metadataCache[gameId] = {
          ...(metadataCache[gameId] || {}),
          reviewPercent: null,
          reviewCount: 0,
          fetchedAt,
          checkedAt: fetchedAt,
        }
      }
    } catch {
      // On error (e.g. 404 or missing game), mark checked so it is not repeated in the next run
      metadataCache[gameId] = {
        ...(metadataCache[gameId] || {}),
        reviewPercent: null,
        reviewCount: 0,
        fetchedAt,
        checkedAt: fetchedAt,
      }
    }
  }

  // Save updated metadata cache to disk
  saveJsonCache(metaCachePath, metadataCache)

  // 4. Process deals, quality filtering, and tiers
  let { deals, free, summary } = processItadDeals(allRawItems, {
    fetchedAt,
    nowMs,
    metadataCache,
    popularityMap,
    targetDealCount: 400,
  })

  // 5. Phase 4: Popular Games Merge (ensure The Witcher 3, Cyberpunk, etc. are included)
  deals = await mergeFlagshipPopularGames(client, deals, metadataCache, fetchedAt)

  // Batch lookup Steam AppIDs for any items missing steamAppId
  const targetIds = [...new Set([...deals, ...free].map((d) => d.itadId))].filter((id) => {
    const item = [...deals, ...free].find((d) => d.itadId === id)
    return item && !item.steamAppId
  })
  if (targetIds.length > 0 && client.getRequestsUsed() < MAX_REQUESTS_PER_RUN) {
    try {
      const map = await client.lookupShopGameIds(targetIds.slice(0, 200), 61)
      if (map && typeof map === 'object') {
        for (const item of [...deals, ...free]) {
          const appId = extractSteamAppId(map[item.itadId])
          if (appId) {
            item.steamAppId = appId
            if (item.shop?.id === 61 || item.shop?.name === 'Steam') {
              item.directUrl = `https://store.steampowered.com/app/${appId}`
              item.url = item.directUrl
            } else {
              item.steamUrl = `https://store.steampowered.com/app/${appId}`
            }
          }
        }
      }
    } catch {
      // Ignore
    }
  }

  return {
    generatedAt: fetchedAt,
    country: DEFAULT_COUNTRY,
    currency: DEFAULT_CURRENCY,
    shops: shops.map((s) => ({ id: s.id, name: s.name })),
    deals,
    free,
    summary,
    stats: {
      requestsUsed: client.getRequestsUsed(),
      perShopCounts,
      emptyShops,
    },
  }
}
