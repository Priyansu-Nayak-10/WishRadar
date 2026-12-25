import { titleKey, isConsoleGame, normalizeFreeTitle } from './wishlistAlerts.js'
import { isActive } from './freeGames.js'
import { matchDealForGame, formatDealPrice, formatStoreName } from './dealsData.js'
import { getIndiaStoreMeta, formatIndiaStorePrice } from './indiaStores.js'
import { normalizeRawgStore, sortStoresByPriority } from './rawgStores.js'
import { fetchWithTimeout } from './snapshots.js'

const ITAD_PRICE_CACHE_KEY = 'wishradar_itad_price_v2_'
const ITAD_CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutes

function pickRawgFallback(rawgStores = [], preferredStoreName = null) {
  const normalized = (Array.isArray(rawgStores) ? rawgStores : [])
    .map((s) => (s && s.name && 'url' in s ? s : normalizeRawgStore(s)))
    .filter((s) => s && s.url)
  if (normalized.length === 0) return null
  return sortStoresByPriority(normalized, preferredStoreName)[0] || null
}

/**
 * Resolves the price, deal, free, no_deal, console, or error state for a game.
 * Priority:
 * 1. Console-only games -> console (with RAWG store fallback CTA if available)
 * 2. Currently free (free-now snapshot) -> free_now
 * 3. Always-free list -> always_free
 * 4. Existing deals snapshot -> deal / price
 * 5. Live ITAD price -> deal (cut > 0) / price (cut === 0) / no_deal
 * 6. Fetch error -> error (with RAWG store fallback CTA if available)
 * 7. Untracked -> untracked (with RAWG store fallback CTA if available)
 */
export function resolveGameOffer(game, sources = {}) {
  if (!game) {
    return { type: 'none', message: 'No game information', ctaUrl: null, ctaText: null }
  }

  const rawTitle = game.name || game.title || ''
  const tKey = titleKey(rawTitle)

  const rawgStores = Array.isArray(sources.rawgStores)
    ? sources.rawgStores
    : Array.isArray(game.stores)
      ? game.stores.map(normalizeRawgStore).filter(Boolean)
      : []

  // 0. Console games: no price lookup, but still provide RAWG store link if available
  if (isConsoleGame(game)) {
    const fallback = pickRawgFallback(rawgStores)
    return {
      type: 'console',
      isConsole: true,
      message: 'Price not tracked for consoles',
      canFetchLive: false,
      ctaUrl: fallback?.url || null,
      ctaText: fallback ? `View on ${fallback.name}` : null,
    }
  }

  const {
    currentFreeGames: rawCurrentFree,
    freeGames: legacyFreeGames,
    alwaysFreeGames: rawAlwaysFree,
    alwaysFree: legacyAlwaysFree,
    deals = [],
    livePrice = null,
    fetchError = null,
    now = Date.now(),
  } = sources
  const currentFreeGames = rawCurrentFree ?? legacyFreeGames ?? []
  const alwaysFreeGames = rawAlwaysFree ?? legacyAlwaysFree ?? []

  // 1. Currently free (free-now snapshot)
  if (!game.isComingSoon && Array.isArray(currentFreeGames) && currentFreeGames.length > 0 && tKey) {
    const matchedFree = currentFreeGames.find((f) => {
      if (!f) return false
      if (!isActive(f, now)) return false
      const startVal = f.startDate || f.start_date
      if (startVal) {
        const startMs = Date.parse(startVal)
        if (Number.isFinite(startMs) && startMs > now) return false
      }
      if (f.type && String(f.type).trim().toLowerCase() !== 'game') return false
      const fTitle = f.title || f.name || ''
      return titleKey(normalizeFreeTitle(fTitle)) === tKey
    })

    if (matchedFree) {
      const claimUrl =
        matchedFree.claimUrl ||
        matchedFree.open_giveaway_url ||
        matchedFree.url ||
        matchedFree.link ||
        (matchedFree.slug && !/^[0-9a-f-]{30,}$/i.test(matchedFree.slug)
          ? `https://store.epicgames.com/p/${matchedFree.slug}`
          : null) ||
        matchedFree.gamerpower_url ||
        'https://store.epicgames.com/free-games'

      const regularAmt =
        matchedFree.regular ||
        matchedFree.originalPrice ||
        (matchedFree.worth && typeof matchedFree.worth === 'object' ? matchedFree.worth.amount : null) ||
        null

      return {
        type: 'free_now',
        badge: 'FREE NOW',
        badgeType: 'free',
        price: 0,
        formattedPrice: 'Free',
        regular: regularAmt,
        formattedRegular: regularAmt ? formatDealPrice(regularAmt) : null,
        discount: 100,
        store: matchedFree.store || 'Epic Games Store',
        endDate: matchedFree.endDate || matchedFree.end_date || null,
        ctaText: 'Claim free',
        ctaUrl: claimUrl,
        isLowestEver: true,
      }
    }
  }

  // 2. Always-free list
  if (Array.isArray(alwaysFreeGames) && alwaysFreeGames.length > 0 && tKey) {
    const matchedAlways = alwaysFreeGames.find((a) => {
      if (!a) return false
      const aTitle = a.title || a.name || ''
      return titleKey(aTitle) === tKey
    })

    if (matchedAlways) {
      const playUrl =
        matchedAlways.game_url ||
        matchedAlways.gameUrl ||
        matchedAlways.profileUrl ||
        matchedAlways.url ||
        null
      const fallback = !playUrl ? pickRawgFallback(rawgStores) : null

      return {
        type: 'always_free',
        badge: 'ALWAYS FREE',
        badgeType: 'free',
        price: 0,
        formattedPrice: 'Free',
        store: matchedAlways.publisher || matchedAlways.platform || 'PC',
        ctaText: playUrl ? 'Play free' : (fallback ? `View on ${fallback.name}` : 'Play free'),
        ctaUrl: playUrl || fallback?.url || null,
      }
    }
  }

  // 3. ITAD stores already attached on the game (e.g. from ITAD search) or livePrice.stores
  const preloadedStores =
    Array.isArray(game.stores) &&
    typeof game.stores[0]?.store === 'string' &&
    typeof game.stores[0]?.price === 'number'
      ? game.stores
      : []
  const liveStores = Array.isArray(livePrice?.stores) ? livePrice.stores : []
  const rawItadStores = liveStores.length > 0 ? liveStores : preloadedStores
  const itadStores = rawItadStores.filter((s) =>
    getIndiaStoreMeta(s.storeId, s.store).allowlisted
  )

  const best = itadStores.find(
    (s) => s.bestEligible ?? getIndiaStoreMeta(s.storeId, s.store).bestEligible
  )
  if (best) {
    const meta = getIndiaStoreMeta(best.storeId, best.store)
    const isApproximate = Boolean(best.isApproximate ?? meta.isApproximate)
    const discount = isApproximate ? 0 : Math.round(Number(best.cut || 0))
    const storeName = formatStoreName(best.store) || 'Store'
    const historyLow = livePrice?.historyLow ?? game.historyLow ?? null
    const isLowestEver = historyLow !== null && best.price <= historyLow
    return {
      type: discount > 0 ? 'deal' : 'price',
      badge: discount > 0 ? `-${discount}%` : null,
      badgeType: discount > 0 ? 'sale' : null,
      price: best.price,
      formattedPrice: formatIndiaStorePrice(formatDealPrice(best.price), isApproximate),
      regular: best.regular,
      formattedRegular: isApproximate
        ? null
        : (best.regular > best.price ? formatDealPrice(best.regular) : null),
      discount,
      isApproximate,
      store: storeName,
      isLowestEver,
      historyLow,
      formattedHistoryLow: historyLow != null ? formatDealPrice(historyLow) : null,
      expiry: best.expiry || null,
      ctaText: discount > 0 ? `Get deal on ${storeName}` : `View on ${storeName}`,
      ctaUrl: best.url || null,
      stores: itadStores,
    }
  }

  // 4. Existing deals snapshot (itad-deals.json)
  if (Array.isArray(deals) && deals.length > 0) {
    const matchedDeal = matchDealForGame(game, deals)
    if (matchedDeal && typeof matchedDeal.price === 'number') {
      const storeName = formatStoreName(matchedDeal.shop?.name || matchedDeal.shop) || 'Store'
      const meta = getIndiaStoreMeta(matchedDeal.shop?.id ?? matchedDeal.storeId, storeName)
      if (meta.bestEligible) {
        const isApproximate = Boolean(matchedDeal.isApproximate ?? meta.isApproximate)
        const discount = isApproximate ? 0 : Math.round(Number(matchedDeal.cut || 0))
        const fallback = pickRawgFallback(rawgStores, storeName)
        const ctaUrl = matchedDeal.url || fallback?.url || null
        return {
          type: discount > 0 ? 'deal' : 'price',
          badge: discount > 0 ? `-${discount}%` : null,
          badgeType: discount > 0 ? 'sale' : null,
          price: matchedDeal.price,
          formattedPrice: formatIndiaStorePrice(formatDealPrice(matchedDeal.price), isApproximate),
          regular: matchedDeal.regular,
          formattedRegular: isApproximate
            ? null
            : (matchedDeal.regular ? formatDealPrice(matchedDeal.regular) : null),
          discount,
          isApproximate,
          store: storeName,
          isLowestEver: Boolean(matchedDeal.isLowestEver),
          historyLow: matchedDeal.historyLow ?? null,
          formattedHistoryLow: matchedDeal.historyLow != null ? formatDealPrice(matchedDeal.historyLow) : null,
          expiry: matchedDeal.expiry || null,
          ctaText: matchedDeal.url
            ? (discount > 0 ? `Get deal on ${storeName}` : `View on ${storeName}`)
            : (fallback ? `View on ${fallback.name}` : 'Get deal'),
          ctaUrl,
          stores: itadStores,
        }
      }
    }
  }

  // 5. Live ITAD price result (single-deal fallback shape)
  if (livePrice) {
    const deal = livePrice.deal || (typeof livePrice.price === 'number' ? livePrice : null)
    if (deal && typeof deal.price === 'number') {
      const storeName = formatStoreName(deal.shop?.name || deal.shop || deal.store) || 'Store'
      const meta = getIndiaStoreMeta(deal.storeId ?? deal.shop?.id, storeName)
      if (meta.bestEligible) {
        const isApproximate = Boolean(deal.isApproximate ?? meta.isApproximate)
        const discount = isApproximate ? 0 : Math.round(Number(deal.cut || 0))
        const fallback = pickRawgFallback(rawgStores, storeName)
        const ctaUrl = deal.url || fallback?.url || null
        return {
          type: discount > 0 ? 'deal' : 'price',
          badge: discount > 0 ? `-${discount}%` : null,
          badgeType: discount > 0 ? 'sale' : null,
          price: deal.price,
          formattedPrice: formatIndiaStorePrice(formatDealPrice(deal.price), isApproximate),
          regular: deal.regular,
          formattedRegular: isApproximate
            ? null
            : (deal.regular ? formatDealPrice(deal.regular) : null),
          discount,
          isApproximate,
          store: storeName,
          isLowestEver: Boolean(deal.isLowestEver),
          historyLow: livePrice.historyLow ?? deal.historyLow ?? null,
          formattedHistoryLow: (livePrice.historyLow ?? deal.historyLow) != null
            ? formatDealPrice(livePrice.historyLow ?? deal.historyLow)
            : null,
          expiry: deal.expiry || null,
          ctaText: deal.url
            ? (discount > 0 ? `Get deal on ${storeName}` : `View on ${storeName}`)
            : (fallback ? `View on ${fallback.name}` : 'Get deal'),
          ctaUrl,
          stores: itadStores,
        }
      }
    }

    if (livePrice.status === 'no_deal') {
      const historyLow = livePrice.historyLow ?? game.historyLow ?? null
      return {
        type: 'no_deal',
        message: 'No active deals right now',
        historyLow,
        formattedHistoryLow: historyLow != null ? formatDealPrice(historyLow) : null,
        canFetchLive: false,
        ctaUrl: null,
        ctaText: null,
        stores: itadStores,
      }
    }
  }

  // 5. Failed request
  if (fetchError) {
    const fallback = pickRawgFallback(rawgStores)
    return {
      type: 'error',
      message: "Couldn't load price",
      canRetry: true,
      error: fetchError,
      ctaUrl: fallback?.url || null,
      ctaText: fallback ? `View on ${fallback.name}` : null,
    }
  }

  // 6. Untracked / not yet queried
  const fallback = pickRawgFallback(rawgStores)
  return {
    type: 'untracked',
    message: 'No current deal found for PC',
    canFetchLive: true,
    ctaUrl: fallback?.url || null,
    ctaText: fallback ? `View on ${fallback.name}` : null,
  }
}

/**
 * Fetch a single game price from /api/itad-prices, cached in sessionStorage for 30 minutes.
 * Returns { status: 'found' | 'no_deal', deal: Object|null, itadId: string|null }.
 */
export async function fetchLiveItadPrice(gameOrTitle, signal) {
  const isObj = typeof gameOrTitle === 'object' && gameOrTitle !== null
  const rawTitle = isObj ? (gameOrTitle.title || gameOrTitle.name || '') : String(gameOrTitle || '')
  const itadId = isObj ? (gameOrTitle.itadId || null) : null
  const steamAppId = isObj ? (gameOrTitle.steamAppId || null) : null

  if (!rawTitle && !itadId) return { status: 'no_deal', deal: null, stores: [], historyLow: null, itadId: null }
  const tKey = titleKey(rawTitle)
  if (!tKey && !itadId) return { status: 'no_deal', deal: null, stores: [], historyLow: null, itadId: null }

  const cacheKey = `${ITAD_PRICE_CACHE_KEY}${itadId ? `id_${itadId}` : tKey}`

  // 1. Check sessionStorage cache
  try {
    const cached = sessionStorage.getItem(cacheKey)
    if (cached) {
      const { time, data } = JSON.parse(cached)
      if (Date.now() - time < ITAD_CACHE_TTL_MS && data && typeof data === 'object' && 'status' in data) {
        return data
      }
    }
  } catch {
    // Continue if sessionStorage is unavailable
  }

  // 2. Query /api/itad-prices
  let response
  try {
    if (itadId || steamAppId) {
      response = await fetchWithTimeout('/api/itad-prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          titles: [{ itadId, title: rawTitle.trim(), steamAppId }],
        }),
        signal,
      })
    } else {
      response = await fetchWithTimeout(
        `/api/itad-prices?titles=${encodeURIComponent(rawTitle.trim())}`,
        { signal }
      )
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    const netErr = new Error(
      err?.name === 'TimeoutError'
        ? 'Price lookup timed out. Please try again.'
        : (err?.message || 'Network error while fetching price')
    )
    netErr.code = 'NETWORK_ERROR'
    throw netErr
  }

  if (response.status === 429) {
    const rateErr = new Error('Price lookup rate limit reached. Please try again shortly.')
    rateErr.code = 'RATE_LIMIT'
    throw rateErr
  }
  if (!response.ok) {
    const httpErr = new Error(`Failed to fetch price (${response.status})`)
    httpErr.code = 'HTTP_ERROR'
    httpErr.status = response.status
    throw httpErr
  }

  const contentType = response.headers?.get?.('content-type') || ''
  if (!contentType.toLowerCase().includes('application/json')) {
    const nonJsonErr = new Error('Price service returned a non-JSON response')
    nonJsonErr.code = 'NON_JSON'
    throw nonJsonErr
  }

  const result = await response.json()
  const priceEntry =
    (itadId && result?.prices?.[itadId]) ||
    result?.prices?.[rawTitle.trim()] ||
    Object.values(result?.prices || {})[0] ||
    null
  const dealData = priceEntry?.deal || null
  const stores = Array.isArray(priceEntry?.stores) ? priceEntry.stores : []

  const payload = {
    status: (dealData || stores.length > 0) ? 'found' : 'no_deal',
    deal: dealData,
    stores,
    historyLow: priceEntry?.historyLow ?? null,
    itadId: priceEntry?.itadId || itadId || null,
    steamAppId: priceEntry?.steamAppId || steamAppId || null,
  }

  // 3. Cache valid response
  try {
    sessionStorage.setItem(
      cacheKey,
      JSON.stringify({ time: Date.now(), data: payload })
    )
  } catch {
    // Continue if storage quota exceeded
  }

  return payload
}
