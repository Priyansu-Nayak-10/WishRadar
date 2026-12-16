import { formatDealTitle, formatStoreName } from './dealsData.js'

/**
 * Normalizes a card item from any page into the object shape expected by GameDetailModal.
 */
export function mapDealToModalInput(deal) {
  if (!deal) return null
  const displayTitle = formatDealTitle(deal.title) || deal.title || 'Game'
  const storeName = formatStoreName(deal.shop?.name || deal.store || 'PC Store')
  return {
    name: displayTitle,
    title: displayTitle,
    image: deal.image || null,
    background_image: deal.image || null,
    steamAppId: deal.steamAppId || null,
    itadId: deal.itadId || null,
    slug: deal.slug || null,
    released: deal.released || null,
    rating: deal.reviewPercent != null ? Number((deal.reviewPercent / 20).toFixed(1)) : null,
    platforms: ['PC'],
    stores: storeName
      ? [{ name: storeName, url: deal.directUrl || deal.url || null }]
      : [],
    source: 'deal',
  }
}

export function mapComingSoonToModalInput(item, { isGiveaway = false, releaseLabel = null, dealMatch = null } = {}) {
  if (!item) return null
  const title = item.title || item.name || 'Game'
  const image = item.image || item.background_image || null
  const openUrl = isGiveaway
    ? item.slug && !/^[0-9a-f-]{30,}$/i.test(item.slug)
      ? `https://store.epicgames.com/p/${item.slug}`
      : `https://store.epicgames.com/browse?q=${encodeURIComponent(title)}`
    : item.slug
      ? `https://rawg.io/games/${item.slug}`
      : `https://rawg.io/games/${item.id}`

  return {
    name: title,
    title,
    image,
    background_image: image,
    steamAppId: dealMatch?.steamAppId || item.steamAppId || null,
    itadId: dealMatch?.itadId || null,
    rawgId: !isGiveaway ? item.id || null : null,
    slug: item.slug || null,
    released: item.released || item.startDate || null,
    startDate: item.startDate || null,
    releaseLabel: releaseLabel || null,
    isComingSoon: true,
    isUpcomingGiveaway: Boolean(isGiveaway),
    genres: Array.isArray(item.genres) ? item.genres : [],
    platforms: Array.isArray(item.platforms) ? item.platforms : isGiveaway ? ['PC'] : [],
    stores: isGiveaway
      ? [{ name: 'Epic Games Store', url: openUrl }]
      : Array.isArray(item.stores)
        ? item.stores
        : [],
    source: isGiveaway ? 'epic-upcoming' : 'rawg-upcoming',
  }
}

export function mapSavedGameToModalInput(game, { deal = null, steamAppId = null, image = null, source = 'wishlist' } = {}) {
  if (!game) return null
  const title = game.title || game.name || 'Game'
  const resolvedImage = image || game.image || game.background_image || null
  return {
    name: title,
    title,
    image: resolvedImage,
    background_image: resolvedImage,
    steamAppId: steamAppId || game.steamAppId || deal?.steamAppId || null,
    itadId: deal?.itadId || game.itadId || null,
    slug: game.slug || null,
    released: game.released || null,
    platforms: game.platform ? [game.platform] : ['PC'],
    stores: game.url ? [{ name: game.platform || 'Store', url: game.url }] : [],
    source: game.source || source,
  }
}
