export const CLAIM_TYPE_TABS = [
  { label: 'Games', value: 'games' },
  { label: 'DLC & loot', value: 'dlc' },
  { label: 'Early access', value: 'early' },
]

export function getClaimTypeBucket(game) {
  const t = String(game?.type || 'Game').toLowerCase()
  if (t.includes('early') || t.includes('beta')) return 'early'
  if (t.includes('dlc') || t.includes('loot') || t === 'other') return 'dlc'
  return 'games'
}

export function getClaimSecondaryBadge(game) {
  const t = String(game?.type || '').toLowerCase()
  if (t.includes('dlc')) return 'DLC'
  if (t.includes('loot') || t === 'other') return 'Loot'
  if (t.includes('early') || t.includes('beta')) return 'Early'
  return null
}

export function formatComingStartBadge(startDate) {
  if (!startDate) return 'TBA'
  const d = new Date(startDate)
  if (Number.isNaN(d.getTime())) return 'TBA'
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    day: 'numeric',
  }).format(d)
}

export function resolveClaimUrl(game) {
  if (!game) return '#'
  return (
    game.open_giveaway_url ||
    (game.slug && !/^[0-9a-f-]{30,}$/i.test(game.slug)
      ? `https://store.epicgames.com/p/${game.slug}`
      : '') ||
    game.gamerpower_url ||
    '#'
  )
}

export const STORE_CHIPS = [
  { label: 'All', value: 'all' },
  { label: 'Epic', value: 'epic' },
  { label: 'Steam', value: 'steam' },
  { label: 'EA Store', value: 'ea store' },
  { label: 'GOG', value: 'gog' },
  { label: 'itch.io', value: 'itch.io' },
  { label: 'IndieGala', value: 'indiegala' },
  { label: 'STOVE', value: 'stove' },
]

export const SORT_OPTIONS = [
  { label: 'Ending soon', value: 'ending' },
  { label: 'Highest value', value: 'value' },
  { label: 'Recently added', value: 'recent' },
]

export const ALWAYS_PLATFORM_OPTIONS = [
  { label: 'All platforms', value: 'all' },
  { label: 'PC', value: 'pc' },
  { label: 'Browser', value: 'browser' },
]

export const ALWAYS_SORT_OPTIONS = [
  { label: 'Newest', value: 'newest' },
  { label: 'A–Z', value: 'az' },
  { label: 'Z–A', value: 'za' },
]
