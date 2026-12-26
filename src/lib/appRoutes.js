export const TABS = [
  { id: 'discover', label: 'Home' },
  { id: 'free', label: 'Free Now' },
  { id: 'deals', label: 'Deals' },
  { id: 'wishlist', label: 'Wishlist' },
  { id: 'news', label: 'News' },
]

export const KNOWN_ROUTE_TABS = new Set([
  'discover',
  'free',
  'deals',
  'sales',
  'library',
  'wishlist',
  'news',
  'account',
  'search',
  'signin',
  'signup',
  'forgot',
  'reset-password',
  'privacy',
  'terms',
  'data-deletion',
])

export const ROUTE_TITLES = {
  discover: 'WishRadar | Your Game Intelligence',
  free: 'Free Games | WishRadar',
  deals: 'Game Deals | WishRadar',
  sales: 'Sale Calendar | WishRadar',
  library: 'Library | WishRadar',
  wishlist: 'Wishlist | WishRadar',
  news: 'Gaming News | WishRadar',
  account: 'Account | WishRadar',
  search: 'Search | WishRadar',
  signin: 'Sign In | WishRadar',
  signup: 'Sign Up | WishRadar',
  forgot: 'Reset Password | WishRadar',
  'reset-password': 'Set New Password | WishRadar',
  privacy: 'Privacy Policy | WishRadar',
  terms: 'Terms of Service | WishRadar',
  'data-deletion': 'Data Deletion Instructions | WishRadar',
  'not-found': 'Page Not Found | WishRadar',
}

export function resolveInitialRouteTab(loc = typeof window !== 'undefined' ? window.location : null) {
  if (!loc) return 'discover'
  const hashStr = String(loc.hash || '')
  const searchParams = new URLSearchParams(loc.search || '')
  if (/(?:^|[#&?])type=recovery(?:&|$)/.test(hashStr) || searchParams.get('type') === 'recovery') {
    return 'reset-password'
  }
  const pathTab = String(loc.pathname || '').replace(/^\/+|\/+$/g, '')
  const rawHash = hashStr.split('&')[0].replace(/^#\/?/, '').split('=')[0]
  const hashTab = rawHash.replace(/^\/+|\/+$/g, '')
  const route = pathTab || hashTab || 'discover'
  if (route === 'coming' || route === 'always') return 'free'
  if (route === 'wishlist') {
    if (searchParams.get('tab') === 'owned' || rawHash === 'owned') return 'library'
  }
  return KNOWN_ROUTE_TABS.has(route) ? route : 'not-found'
}

export function getRouteTitle(route) {
  return ROUTE_TITLES[route] || (KNOWN_ROUTE_TABS.has(route) ? 'WishRadar' : 'Page Not Found | WishRadar')
}
