import { createHash } from 'node:crypto'

export const USER_AGENT = 'WishRadar/1.0 (free portfolio project)'

export const NEWS_FEEDS = [
  { source: 'IGN', url: 'https://www.ign.com/rss/v2/articles/feed', limit: 20 },
  { source: 'PC Gamer', url: 'https://www.pcgamer.com/feeds.xml', limit: 20 },
  { source: 'GameSpot', url: 'https://www.gamespot.com/feeds/mashup/', limit: 20 },
  { source: 'Eurogamer', url: 'https://www.eurogamer.net/feed', limit: 20 },
  { source: 'VGC', url: 'https://www.videogameschronicle.com/feed/', limit: 20 },
  { source: 'Polygon', url: 'https://www.polygon.com/rss/index.xml', limit: 20 },
  { source: 'Rock Paper Shotgun', url: 'https://www.rockpapershotgun.com/feed', limit: 20 },
  { source: 'GamesRadar+', url: 'https://www.gamesradar.com/feeds.xml', limit: 20 },
  { source: 'Kotaku', url: 'https://kotaku.com/rss', limit: 20 },
  { source: 'Push Square', url: 'https://www.pushsquare.com/feeds/latest', limit: 20 },
  { source: 'Pure Xbox', url: 'https://www.purexbox.com/feeds/latest', limit: 20 },
  { source: 'Nintendo Life', url: 'https://www.nintendolife.com/feeds/latest', limit: 20 },
  { source: 'Nintendo Everything', url: 'https://nintendoeverything.com/feed/', limit: 15 },
  { source: 'Gematsu', url: 'https://www.gematsu.com/feed', limit: 20 },
  { source: 'Pocket Gamer', url: 'https://www.pocketgamer.com/index.rss', limit: 20 },
  { source: 'Insider Gaming', url: 'https://insider-gaming.com/feed/', limit: 15 },
  { source: 'GamesIndustry.biz', url: 'https://www.gamesindustry.biz/feed', limit: 20 },
]


export const MULTI_VERTICAL_SOURCES = new Set([
  'IGN',
  'Polygon',
  'GamesRadar+',
  'PC Gamer',
  'GameSpot',
  'Kotaku',
  'GameBeeper',
  "Tom's Hardware",
])

export const NON_GAMING_URL_PATTERNS = [
  '/entertainment/',
  '/movies/',
  '/movie/',
  '/tv/',
  '/television/',
  '/film/',
  '/anime/',
  '/comics/',
  '/books/',
  '/software/windows/',
  '/tech-industry/',
  '/deals/',
  '/shopping/',
  '/reviews/tv',
  '/live-action-shows/',
  '/sci-fi-movies/',
  '/lord-of-the-rings-tv-shows/',
  '/peripherals/wearable-tech/',
  '/streaming/',
  '/music/',
  '/science/',
  '/space/',
]

export const NON_GAMING_CATEGORIES = new Set([
  'movies',
  'movie',
  'tv',
  'television',
  'film',
  'anime',
  'manga',
  'comics',
  'books',
  'streaming',
  'deals',
  'shopping',
  'black friday',
  'cyber monday',
  'windows',
  'linux',
])

export const SHOPPING_BLOCKLIST = [
  'black friday',
  'cyber monday',
  'best deals',
  'deals:',
  'deal alert',
  'coupon',
  'promo code',
  'where to buy',
  'preorder bonus',
  /\bbest\b.*\bunder\s*\$/i,
  /\b\d+%\s*off\b/i,
  'steal for $',
  'tech gifts',
  'trading card',
  'board game',
  'gift guide',
  'save $',
]

export const TOPIC_META = {
  announcements: { id: 'announcements', label: 'Announcements', colorToken: '--c-topic-announcements', icon: 'megaphone' },
  'upcoming-releases': { id: 'upcoming-releases', label: 'Upcoming releases', colorToken: '--c-topic-upcoming', icon: 'calendar' },
  'updates-patches': { id: 'updates-patches', label: 'Updates & patches', colorToken: '--c-topic-updates', icon: 'wrench' },
  reviews: { id: 'reviews', label: 'Reviews', colorToken: '--c-topic-reviews', icon: 'star' },
  esports: { id: 'esports', label: 'Esports', colorToken: '--c-topic-esports', icon: 'trophy' },
  'gaming-tech': { id: 'gaming-tech', label: 'Gaming tech', colorToken: '--c-topic-tech', icon: 'chip' },
  'rumours-leaks': { id: 'rumours-leaks', label: 'Rumours & leaks', colorToken: '--c-topic-rumours', icon: 'eye' },
  events: { id: 'events', label: 'Events', colorToken: '--c-topic-events', icon: 'sparkles' },
  'industry-developers': { id: 'industry-developers', label: 'Developers', colorToken: '--c-topic-industry', icon: 'building' },
  controversies: { id: 'controversies', label: 'Controversies', colorToken: '--c-topic-controversies', icon: 'alert' },
  community: { id: 'community', label: 'Community', colorToken: '--c-topic-community', icon: 'users' },
  news: { id: 'news', label: 'News', colorToken: '--c-topic-news', icon: 'gamepad' },
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'taid',
  'cmpid',
  'ref',
  'ref_src',
  'src',
  'guccounter',
  'guce_referrer',
  'guce_referrer_sig',
])




export function fixMojibake(text = '') {
  return String(text)
    .replace(/Â·/g, '·')
    .replace(/â€™/g, "'")
    .replace(/â€˜/g, "'")
    .replace(/â€œ/g, '"')
    .replace(/â€\u009d|â€/g, '"')
    .replace(/â€“/g, '–')
    .replace(/â€”/g, '—')
    .replace(/â€¦/g, '…')
}

export function decodeHtmlEntities(text = '') {
  const named = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    middot: '·',
    bull: '•',
    ndash: '–',
    mdash: '—',
    hellip: '…',
    lsquo: "'",
    rsquo: "'",
    ldquo: '"',
    rdquo: '"',
  }

  return fixMojibake(String(text))
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code)
      return Number.isFinite(n) ? String.fromCodePoint(n) : ''
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = Number.parseInt(hex, 16)
      return Number.isFinite(n) ? String.fromCodePoint(n) : ''
    })
    .replace(/&([a-z]+);/gi, (match, name) => named[name.toLowerCase()] ?? match)
}

export function stripHtml(text = '') {
  return decodeHtmlEntities(String(text))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function cleanTitle(raw = '', source = '') {
  let title = stripHtml(raw)
  if (source) {
    const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    title = title.replace(new RegExp(`\\s*[-|–—:]\\s*${escaped}(?:\\.com|\\.net)?$`, 'i'), '')
  }
  title = title.replace(/\s*[-|–—]\s*(IGN|PC Gamer|GameSpot|Eurogamer(?:\.net)?|VGC|Polygon|Rock Paper Shotgun|GamesRadar\+?|Kotaku|Push Square|Pure Xbox)$/i, '')
  return title.trim()
}

export function cleanSummary(raw = '', maxLength = 200) {
  let plain = stripHtml(raw)
  if (!plain) return ''

  // Strip trailing noise & spoilers
  plain = plain.replace(/The post[\s\S]*appeared first on[\s\S]*$/i, '')
  plain = plain.replace(/Warning:\s*spoilers[\s\S]*?(?:follow|ahead)[\s\S]*?[.!?]/gi, '')
  plain = plain.replace(/(?:\[?\b(?:Read more|Read full article|Read the full article|Continue reading|Source:[\s\S]*)\b\]?[.…\s]*)$/i, '')
  plain = plain.replace(/^(?:Source:\s*)/i, '')
  plain = plain.trim()

  if (!plain) return ''
  if (plain.length <= maxLength) return plain

  const sliced = plain.slice(0, maxLength - 1)
  const lastSpace = sliced.lastIndexOf(' ')
  const cut = lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced
  return `${cut.replace(/[.,;:\-–—\s]+$/, '')}…`
}

export function stripTrackingParams(rawUrl = '') {
  const trimmed = decodeHtmlEntities(String(rawUrl)).trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    for (const key of [...parsed.searchParams.keys()]) {
      const lower = key.toLowerCase()
      if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) {
        parsed.searchParams.delete(key)
      }
    }
    parsed.hash = ''
    return parsed.toString()
  } catch {
    return ''
  }
}

export function hashId(link = '') {
  return createHash('sha256').update(String(link)).digest('hex').slice(0, 16)
}

export function normalizeDate(raw = '') {
  const str = String(raw || '').trim()
  if (!str) return null
  const ms = Date.parse(str)
  if (!Number.isFinite(ms)) return null
  return new Date(ms).toISOString()
}
