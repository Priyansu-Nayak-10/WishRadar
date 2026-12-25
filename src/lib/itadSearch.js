import { formatDealPrice, formatStoreName } from './dealsData.js'
import { getIndiaStoreMeta, formatIndiaStorePrice } from './indiaStores.js'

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
    directUrl = rawUrl || `https://www.xbox.com/en-IN/search?q=${encodeURIComponent(title)}`
  } else if (sId === 16 || shopName === 'Epic Game Store') {
    directUrl = rawUrl || ''
  }

  return { directUrl, steamUrl }
}

const EDITION_SUFFIX_RE =
  /[\s:-]*(?:\b(?:digital\s+deluxe|deluxe|gold|ultimate|complete|goty|game\s+of\s+the\s+year|definitive|collector(?:'s)?|premium|special|enhanced|anniversary|royal|standard|director(?:'s)?\s+cut)\b(?:\s+edition)?)\s*$/i

/**
 * Extracts a clean base title by stripping common edition suffixes.
 * Used to find related editions and bundles for a game.
 */
export function extractBaseTitle(title = '') {
  let clean = String(title || '').trim()
  // Strip trailing edition descriptors iteratively (e.g. "Game - Complete Edition")
  for (let i = 0; i < 2; i++) {
    const next = clean.replace(EDITION_SUFFIX_RE, '').replace(/[\s:-]+$/, '').trim()
    if (next === clean || next.length < 3) break
    clean = next
  }
  return clean
}

/**
 * Classifies an ITAD search item into a normalized type and solid edition/bundle badge label.
 */
export function classifyEditionOrType({ title = '', type = 'game' } = {}) {
  const rawType = String(type || 'game').toLowerCase()
  const t = String(title || '')

  if (rawType === 'dlc') {
    return { normalizedType: 'dlc', badgeLabel: 'DLC', badgeTone: 'dlc' }
  }

  if (
    rawType === 'package' ||
    rawType === 'bundle' ||
    /\b(bundle|trilogy|collection|anthology|shark\s+card)\b/i.test(t) ||
    /&\s*[^-]+(?:card|pack|bundle|pass)\b/i.test(t)
  ) {
    return { normalizedType: 'bundle', badgeLabel: 'Bundle', badgeTone: 'bundle' }
  }

  if (/\benhanced\b/i.test(t)) {
    return { normalizedType: 'game', badgeLabel: 'Enhanced', badgeTone: 'edition' }
  }
  if (/\bdefinitive\b/i.test(t)) {
    return { normalizedType: 'game', badgeLabel: 'Definitive', badgeTone: 'edition' }
  }
  if (/\bcomplete\b/i.test(t)) {
    return { normalizedType: 'game', badgeLabel: 'Complete', badgeTone: 'edition' }
  }
  if (/\b(digital\s+deluxe|deluxe)\b/i.test(t)) {
    return { normalizedType: 'game', badgeLabel: 'Deluxe', badgeTone: 'edition' }
  }
  if (/\bultimate\b/i.test(t)) {
    return { normalizedType: 'game', badgeLabel: 'Ultimate', badgeTone: 'edition' }
  }
  if (/\bgold\b/i.test(t)) {
    return { normalizedType: 'game', badgeLabel: 'Gold', badgeTone: 'edition' }
  }
  if (/\bpremium\b/i.test(t)) {
    return { normalizedType: 'game', badgeLabel: 'Premium', badgeTone: 'edition' }
  }
  if (/\b(goty|game\s+of\s+the\s+year)\b/i.test(t)) {
    return { normalizedType: 'game', badgeLabel: 'GOTY', badgeTone: 'edition' }
  }
  if (/\bdirector(?:'s)?\s+cut\b/i.test(t)) {
    return { normalizedType: 'game', badgeLabel: "Director's Cut", badgeTone: 'edition' }
  }

  return { normalizedType: 'game', badgeLabel: 'Base Game', badgeTone: 'base' }
}

/**
 * Builds a complete, sorted per-store price list from an ITAD /games/prices/v3 entry.
 * Marks the lowest-price store as `isBest: true`.
 */
export function buildStorePriceList(priceEntry, { title = '', steamAppId = null } = {}) {
  if (!priceEntry || !Array.isArray(priceEntry.deals) || priceEntry.deals.length === 0) {
    return {
      stores: [],
      bestPrice: null,
      historyLow: priceEntry?.historyLow?.all?.amount ?? priceEntry?.historyLow?.amount ?? null,
    }
  }

  const byShop = new Map()
  for (const d of priceEntry.deals) {
    if (!d || !d.shop) continue
    const shopId = Number(d.shop.id)
    const rawShopName = d.shop.name || 'Store'
    const meta = getIndiaStoreMeta(shopId, rawShopName)
    if (!meta.allowlisted) continue

    const storeName = formatStoreName(rawShopName)
    const price = Number(d.price?.amount ?? 0)
    const regular = Number(d.regular?.amount ?? 0)
    const cut = Number(d.cut ?? 0)

    if (!Number.isFinite(price) || price < 0) continue

    const existing = byShop.get(shopId)
    if (existing && (existing.price < price || (existing.price === price && existing.cut >= cut))) {
      continue
    }

    const { directUrl } = buildStoreLinks({
      shopId,
      shopName: rawShopName,
      title,
      rawUrl: d.url || '',
      steamAppId,
    })

    let expiryIso = null
    if (d.expiry) {
      const ms = Date.parse(d.expiry)
      if (Number.isFinite(ms)) expiryIso = new Date(ms).toISOString()
    }

    byShop.set(shopId, {
      storeId: shopId,
      store: storeName,
      rawStore: rawShopName,
      tier: meta.tier,
      bestEligible: meta.bestEligible,
      isApproximate: meta.isApproximate,
      price,
      regular,
      formattedPrice: formatIndiaStorePrice(formatDealPrice(price), meta.isApproximate),
      formattedRegular: meta.isApproximate
        ? null
        : (regular > price ? formatDealPrice(regular) : null),
      cut: Math.round(cut),
      currency: d.price?.currency || 'INR',
      url: directUrl || d.url || '',
      rawUrl: d.url || '',
      voucher: d.voucher || null,
      expiry: expiryIso,
      drm: Array.isArray(d.drm) ? d.drm.map((x) => x?.name).filter(Boolean) : [],
      isBest: false,
    })
  }

  const stores = [...byShop.values()].sort((a, b) => {
    if (a.price !== b.price) return a.price - b.price
    return b.cut - a.cut
  })

  // Only Tier 1 & Tier 2 stores can hold BEST PRICE (Tier 3 is comparison list only)
  const bestStore = stores.find((s) => s.bestEligible) || null
  if (bestStore) {
    bestStore.isBest = true
  }

  const historyLowRaw = priceEntry.historyLow?.all?.amount ?? priceEntry.historyLow?.amount ?? null
  const historyLow = historyLowRaw != null && Number.isFinite(Number(historyLowRaw))
    ? Number(historyLowRaw)
    : null

  return {
    stores,
    bestPrice: bestStore,
    historyLow,
  }
}

/**
 * Maps a raw ITAD search item + price entry + Steam AppID into a unified WishRadar search result.
 */
export function mapItadSearchResult(item, priceEntry = null, rawSteamShopId = null) {
  if (!item || !item.id || !item.title) return null

  const steamAppId = extractSteamAppId(rawSteamShopId) || null
  const { normalizedType, badgeLabel, badgeTone } = classifyEditionOrType({
    title: item.title,
    type: item.type,
  })
  const assets = item.assets || {}
  const image = assets.banner600 || assets.banner400 || assets.banner300 || assets.boxart || null

  const { stores, bestPrice, historyLow } = buildStorePriceList(priceEntry, {
    title: item.title,
    steamAppId,
  })

  const bestDealInfo = bestPrice
    ? {
        store: bestPrice.store,
        storeId: bestPrice.storeId,
        tier: bestPrice.tier,
        isApproximate: Boolean(bestPrice.isApproximate),
        price: bestPrice.price,
        regular: bestPrice.regular,
        cut: bestPrice.cut,
        currency: bestPrice.currency,
        url: bestPrice.url,
        expiry: bestPrice.expiry,
        isLowestEver: historyLow !== null && bestPrice.price <= historyLow,
      }
    : null

  return {
    id: item.id,
    itadId: item.id,
    slug: item.slug || '',
    title: item.title,
    name: item.title,
    type: normalizedType,
    rawType: item.type || 'game',
    editionLabel: badgeLabel,
    editionTone: badgeTone,
    image,
    background_image: image,
    steamAppId,
    bestPrice: bestDealInfo,
    stores,
    historyLow,
    isLowestEver: bestDealInfo?.isLowestEver || false,
    source: 'itad',
  }
}
