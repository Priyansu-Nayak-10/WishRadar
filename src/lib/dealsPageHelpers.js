import { buildCardImageCandidates } from './cardImages.js'
import { MAX_PRICE_CAP } from './dealsData.js'

export const PAGE_SIZE = 10

export const PRICE_CAP_OPTIONS = [
  { label: 'Any', value: MAX_PRICE_CAP },
  { label: 'Under ₹500', value: 500 },
  { label: 'Under ₹1,000', value: 1000 },
  { label: 'Under ₹2,000', value: 2000 },
]

export const DEALS_SORT_OPTIONS = [
  { value: 'deals', label: 'Best deals' },
  { value: 'savings', label: 'Biggest discount' },
  { value: 'price', label: 'Lowest price' },
  { value: 'newest', label: 'Newest release' },
  { value: 'expiry', label: 'Ending soon' },
]

export function resolveDealActions(deal, resolvedStore, finalDealUrl, getGameActions) {
  if (typeof getGameActions !== 'function') {
    return { owned: false, wishlisted: false, onToggleOwned: () => {}, onToggleWishlist: () => {} }
  }
  return getGameActions({
    title: deal.title || 'Game',
    platform: resolvedStore,
    image: deal.image,
    source: 'deal',
    sourceId: deal.itadId,
    url: finalDealUrl,
  })
}

export function buildHeroCandidates(deal) {
  if (!deal) return []
  const list = []
  const seen = new Set()
  const push = (src, source) => {
    if (!src || typeof src !== 'string') return
    const t = src.trim()
    if (!t || seen.has(t)) return
    seen.add(t)
    list.push({ src: t, source })
  }
  const appId = deal.steamAppId != null ? String(deal.steamAppId).trim() : ''
  if (appId && appId !== '0' && appId !== 'null' && appId !== 'undefined') {
    push(`https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`, 'steam-header')
    push(`https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_hero.jpg`, 'steam-hero')
  }
  if (deal.image) push(deal.image, 'metadata-image')
  for (const c of buildCardImageCandidates({ steamAppId: deal.steamAppId, image: deal.image })) {
    push(c.src, c.source)
  }
  return list
}
