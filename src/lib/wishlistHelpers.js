import { isConsoleGame } from './wishlistAlerts.js'

export const WISHLIST_SORT_OPTIONS = [
  { value: 'best', label: 'Best deals first' },
  { value: 'recent', label: 'Recently added' },
  { value: 'alpha', label: 'A-Z' },
]

export const WISHLIST_SENSITIVITY_OPTIONS = [
  { value: 'any', label: 'Any sale 25%+' },
  { value: 'good', label: 'Good deals' },
  { value: 'great', label: 'Only great deals' },
]

export const ITAD_CACHE_KEY = 'wishradar_wishlist_itad_v1'

export const POPULAR_STARTER_GAMES = [
  {
    title: 'Cyberpunk 2077',
    image: 'https://cdn.cloudflare.steamstatic.com/steam/apps/1091500/header.jpg',
    platform: 'PC / Steam',
    genre: 'RPG / Open World',
  },
  {
    title: 'The Witcher 3: Wild Hunt',
    image: 'https://cdn.cloudflare.steamstatic.com/steam/apps/292030/header.jpg',
    platform: 'PC / Steam',
    genre: 'RPG / Action',
  },
  {
    title: 'Grand Theft Auto V',
    image: 'https://cdn.cloudflare.steamstatic.com/steam/apps/271590/header.jpg',
    platform: 'PC / Steam',
    genre: 'Action / Adventure',
  },
  {
    title: 'Elden Ring',
    image: 'https://cdn.cloudflare.steamstatic.com/steam/apps/1245620/header.jpg',
    platform: 'PC / Steam',
    genre: 'Action RPG',
  },
]

export function formatCountdown(endDate, now) {
  if (!endDate || endDate === 'N/A') return 'Limited Time'
  const cleanDate = endDate.includes('T') ? endDate : endDate.replace(' ', 'T') + 'Z'
  const end = new Date(cleanDate).getTime()
  if (Number.isNaN(end)) return 'Limited Time'
  const diff = end - (now || Date.now())
  if (diff <= 0) return 'Ended'
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor((diff % 86400000) / 3600000)
  const mins = Math.floor((diff % 3600000) / 60000)
  if (days > 0) return `${days}d ${hours}h left`
  if (hours > 0) return `${hours}h ${mins}m left`
  return `${mins}m left`
}

export function readLocalItadCache() {
  try {
    const raw = localStorage.getItem(ITAD_CACHE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function writeLocalItadCache(cache) {
  try {
    localStorage.setItem(ITAD_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // Ignore storage quota issues
  }
}

export function getConsoleLinks(title, platform = '') {
  const q = encodeURIComponent(title)
  const p = String(platform || '').toLowerCase()
  const links = []
  if (p.includes('playstation') || p.includes('ps')) {
    links.push({ label: 'PS Store', url: `https://store.playstation.com/en-in/search/${q}` })
  }
  if (p.includes('xbox')) {
    links.push({ label: 'Xbox', url: `https://www.xbox.com/en-IN/search?q=${q}` })
  }
  if (p.includes('nintendo') || p.includes('switch')) {
    links.push({ label: 'Nintendo', url: `https://www.nintendo.com/search/#q=${q}` })
  }
  if (links.length === 0) {
    links.push({ label: 'PS Store', url: `https://store.playstation.com/en-in/search/${q}` })
    links.push({ label: 'Xbox', url: `https://www.xbox.com/en-IN/search?q=${q}` })
  }
  return links
}

export function resolveCardState(game, deal, freeGame) {
  const isConsole = isConsoleGame(game?.platform)
  const isDealFree = Boolean(deal && (Number(deal.cut) >= 100 || Number(deal.price) === 0))
  const isFree = Boolean(!isConsole && (freeGame || isDealFree))
  const isOnSale = Boolean(!isConsole && !isFree && deal && Number(deal.cut) > 0)
  if (isConsole) return 'console'
  if (isFree) return 'free'
  if (isOnSale) return 'sale'
  return 'not_on_sale'
}
