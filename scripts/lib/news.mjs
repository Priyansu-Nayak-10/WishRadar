import { createHash } from 'node:crypto'
import { XMLParser } from 'fast-xml-parser'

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

const NEWS_FEED_HOSTS = new Map(
  NEWS_FEEDS.map((feed) => [feed.source.toLowerCase(), new URL(feed.url).hostname.toLowerCase().replace(/^www\./, '')])
)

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

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
  'may', 'might', 'can', 'this', 'that', 'these', 'those', 'it', 'its', 'you',
  'your', 'we', 'our', 'they', 'their', 'he', 'she', 'his', 'her', 'what',
  'which', 'who', 'when', 'where', 'why', 'how', 'all', 'each', 'every', 'more',
  'most', 'other', 'some', 'such', 'no', 'not', 'only', 'own', 'same', 'so',
  'than', 'too', 'very', 'just', 'now', 'here', 'there', 'into', 'over', 'after',
  'before', 'about', 'out', 'up', 'down', 'off', 'new', 'get', 'gets', 'got',
  'says', 'said', 'report', 'reports', 'revealed', 'reveals', 'announced',
  'announces', 'update', 'updates', 'game', 'games', 'gaming', 'trailer',
])

const KNOWN_GAME_ALIASES = [
  ['gta-6', ['gta 6', 'gta vi', 'grand theft auto 6', 'grand theft auto vi']],
  ['elden-ring-nightreign', ['elden ring nightreign', 'nightreign']],
  ['elden-ring', ['elden ring']],
  ['monster-hunter-wilds', ['monster hunter wilds']],
  ['hollow-knight-silksong', ['hollow knight silksong', 'hollow knight: silksong', 'silksong']],
  ['civilization-7', ['civilization 7', 'civilization vii']],
  ['assassins-creed-shadows', ["assassin's creed shadows", 'assassins creed shadows']],
  ['death-stranding-2', ['death stranding 2']],
  ['ghost-of-yotei', ['ghost of yotei']],
  ['witcher-4', ['the witcher 4', 'witcher 4']],
  ['cyberpunk-2077', ['cyberpunk 2077']],
  ['cyberpunk-2', ['cyberpunk 2']],
  ['baldurs-gate-3', ['baldurs gate 3', "baldur's gate 3"]],
  ['call-of-duty', ['call of duty', 'black ops', 'warzone']],
  ['fortnite', ['fortnite']],
  ['minecraft', ['minecraft']],
  ['roblox', ['roblox']],
  ['valorant', ['valorant']],
  ['apex-legends', ['apex legends']],
  ['overwatch-2', ['overwatch 2']],
  ['marvel-rivals', ['marvel rivals']],
  ['marvels-spider-man-2', ["marvel's spider-man 2", 'spider-man 2']],
  ['helldivers-2', ['helldivers 2']],
  ['destiny-2', ['destiny 2']],
  ['world-of-war-craft', ['world of warcraft']],
  ['final-fantasy', ['final fantasy']],
  ['zelda', ['zelda']],
  ['mario-kart', ['mario kart']],
  ['metroid-prime-4', ['metroid prime 4']],
  ['nintendo-switch-2', ['nintendo switch 2', 'switch 2']],
  ['ps5-pro', ['ps5 pro']],
  ['playstation-5', ['playstation 5']],
  ['xbox-series', ['xbox series']],
  ['steam-deck', ['steam deck']],
  ['resident-evil', ['resident evil']],
  ['silent-hill', ['silent hill']],
  ['doom-the-dark-ages', ['doom the dark ages']],
  ['fable', ['fable']],
  ['avowed', ['avowed']],
  ['starfield', ['starfield']],
  ['fallout', ['fallout']],
  ['skyrim', ['skyrim']],
  ['elder-scrolls', ['elder scrolls']],
  ['borderlands-4', ['borderlands 4']],
  ['mafia-the-old-country', ['mafia the old country']],
  ['clair-obscur-expedition-33', ['clair obscur', 'expedition 33']],
  ['kingdom-come-deliverance-2', ['kingdom come deliverance 2']],
  ['split-fiction', ['split fiction']],
  ['subnautica-2', ['subnautica 2']],
  ['ark-2', ['ark 2']],
  ['path-of-exile-2', ['path of exile 2']],
  ['diablo-4', ['diablo 4']],
  ['stardew-valley', ['stardew valley']],
  ['palworld', ['palworld']],
  ['terraria', ['terraria']],
  ['half-life', ['half life', 'half-life']],
  ['counter-strike-2', ['counter strike 2', 'counter-strike 2']],
  ['dota-2', ['dota 2']],
  ['league-of-legends', ['league of legends']],
]

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  trimValues: true,
  isArray: (name) =>
    [
      'item',
      'entry',
      'link',
      'category',
      'media:content',
      'media:thumbnail',
      'enclosure',
    ].includes(name),
})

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

function getText(node) {
  if (node == null) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (typeof node === 'object') {
    if (typeof node['#text'] === 'string' || typeof node['#text'] === 'number') {
      return String(node['#text'])
    }
  }
  return ''
}

function sanitizeArticleLink(rawUrl, source, feedUrl) {
  const cleaned = stripTrackingParams(rawUrl)
  if (!cleaned) return ''

  let allowedHost = ''
  let parsedUrl
  try {
    parsedUrl = new URL(cleaned)
    allowedHost = feedUrl
      ? new URL(feedUrl).hostname.toLowerCase().replace(/^www\./, '')
      : NEWS_FEED_HOSTS.get(String(source || '').toLowerCase()) || ''
  } catch {
    return ''
  }
  if (!allowedHost || parsedUrl.protocol !== 'https:' || parsedUrl.port) return ''

  const host = parsedUrl.hostname.toLowerCase().replace(/^www\./, '')
  return host === allowedHost || host.endsWith(`.${allowedHost}`) ? cleaned : ''
}

function extractLink(item, source, feedUrl) {
  if (!item) return ''
  const links = Array.isArray(item.link) ? item.link : item.link ? [item.link] : []
  for (const entry of links) {
    if (typeof entry === 'string') {
      const cleaned = sanitizeArticleLink(entry, source, feedUrl)
      if (cleaned) return cleaned
    } else if (entry && typeof entry === 'object') {
      const rel = String(entry['@_rel'] || 'alternate').toLowerCase()
      if (rel === 'alternate' && entry['@_href']) {
        const cleaned = sanitizeArticleLink(entry['@_href'], source, feedUrl)
        if (cleaned) return cleaned
      }
    }
  }
  for (const entry of links) {
    if (entry && typeof entry === 'object' && entry['@_href']) {
      const cleaned = sanitizeArticleLink(entry['@_href'], source, feedUrl)
      if (cleaned) return cleaned
    }
  }
  return ''
}

export const BLOCKED_IMAGE_HOSTS = [
  'images.pushsquare.com',
  'videogameschronicle.com/files',
]

export function isBlockedImageUrl(url = '') {
  const lower = String(url || '').toLowerCase()
  return BLOCKED_IMAGE_HOSTS.some((host) => lower.includes(host))
}

function sanitizeHttpsImage(url) {
  if (!url || typeof url !== 'string') return null
  const decoded = decodeHtmlEntities(url).trim()
  try {
    const parsed = new URL(decoded)
    if (parsed.protocol !== 'https:') return null
    const normalized = parsed.toString()
    if (isBlockedImageUrl(normalized)) return null
    return normalized
  } catch {
    return null
  }
}

export function extractOgImageFromHtml(html = '') {
  if (!html || typeof html !== 'string') return null
  const patterns = [
    /<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["'][^>]*>/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*>/i,
  ]
  for (const re of patterns) {
    const match = html.match(re)
    if (match?.[1]) {
      const clean = sanitizeHttpsImage(match[1])
      if (clean) return clean
    }
  }
  return null
}

export async function enrichMissingImagesWithOg(
  articles = [],
  { fetchImpl = fetch, timeoutMs = 4000, maxChecks = 12 } = {}
) {
  const targets = articles
    .filter((article) =>
      article &&
      !article.image &&
      article.source &&
      sanitizeArticleLink(article.link, article.source)
    )
    .slice(0, maxChecks)
  await Promise.all(
    targets.map(async (article) => {
      try {
        const res = await fetchImpl(article.link, {
          headers: { 'User-Agent': USER_AGENT },
          signal: AbortSignal.timeout(timeoutMs),
          redirect: 'manual',
        })
        if (!res.ok || (res.status >= 300 && res.status < 400)) return
        const html = await res.text()
        const ogUrl = extractOgImageFromHtml(html)
        if (!ogUrl) return
        article.image = ogUrl
      } catch {
        // Leave image empty so text-free topic tile renders
      }
    })
  )
  return articles
}

function extractImage(item) {
  const mediaContents = Array.isArray(item['media:content']) ? item['media:content'] : []
  for (const mc of mediaContents) {
    const url = mc?.['@_url']
    const type = String(mc?.['@_type'] || '').toLowerCase()
    const medium = String(mc?.['@_medium'] || '').toLowerCase()
    if (url && (!type || type.startsWith('image/') || medium === 'image')) {
      const safe = sanitizeHttpsImage(url)
      if (safe) return safe
    }
  }

  const thumbnails = Array.isArray(item['media:thumbnail']) ? item['media:thumbnail'] : []
  for (const thumb of thumbnails) {
    const safe = sanitizeHttpsImage(thumb?.['@_url'])
    if (safe) return safe
  }

  const enclosures = Array.isArray(item.enclosure) ? item.enclosure : []
  for (const enc of enclosures) {
    const type = String(enc?.['@_type'] || '').toLowerCase()
    if (enc?.['@_url'] && (!type || type.startsWith('image/'))) {
      const safe = sanitizeHttpsImage(enc['@_url'])
      if (safe) return safe
    }
  }

  const htmlCandidates = [
    getText(item['content:encoded']),
    getText(item.description),
    getText(item.content),
    getText(item.summary),
  ]
  for (const html of htmlCandidates) {
    if (!html) continue
    const imgMatch = html.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)
    if (imgMatch?.[1]) {
      const safe = sanitizeHttpsImage(imgMatch[1])
      if (safe) return safe
    }
  }

  return null
}

function detectPlatformsFromText(text = '') {
  const lower = String(text).toLowerCase()
  const found = []
  if (/\b(pc|steam|windows|epic games store|steam deck)\b/.test(lower)) found.push('PC')
  if (/\b(playstation|ps5|ps4|psvr|sony)\b/.test(lower)) found.push('PlayStation')
  if (/\b(xbox|series x|series s|game pass)\b/.test(lower)) found.push('Xbox')
  if (/\b(nintendo switch|switch 2|switch)\b/.test(lower)) found.push('Switch')
  if (/\b(ios|android|mobile|iphone|ipad|apple arcade)\b/.test(lower)) found.push('Mobile')
  return found
}

export function classifyPlatformGroups(platforms = [], article = {}) {
  const groups = new Set()
  for (const p of Array.isArray(platforms) ? platforms : []) {
    if (p === 'PC') groups.add('pc')
    if (p === 'PlayStation' || p === 'Xbox' || p === 'Switch') groups.add('console')
    if (p === 'Mobile') groups.add('mobile')
  }
  const source = String(article?.source || '').toLowerCase()
  if (source === 'pocket gamer') groups.add('mobile')
  if (source === 'push square' || source === 'pure xbox' || source === 'nintendo life' || source === 'nintendo everything') {
    groups.add('console')
  }
  if (source === 'rock paper shotgun' || source === 'pc gamer') groups.add('pc')
  return [...groups]
}

export function classifyArticleTopics(article = {}) {
  const title = String(article.title || '')
  const summary = String(article.summary || '')
  const source = String(article.source || '').toLowerCase()
  const link = String(article.link || '').toLowerCase()
  const text = `${title} ${summary}`.toLowerCase()
  const topics = []

  if (/\b(esports|tournament|championship|worlds|major|lcs|lec|vct|dreamhack|evo|ti\d+|prize pool|roster|pro player|scrim)\b/.test(text) || source === 'dot esports') {
    topics.push('esports')
  }
  if (/\b(rumou?r|leak|leaked|insider|datamine|datamined|unannounced|reportedly|allegedly|speculation)\b/.test(text)) {
    topics.push('rumours-leaks')
  }
  if (/\b(patch|update|hotfix|patch notes|bug fix|balance|season \d+|dlc|expansion|title update|version \d+\.\d+)\b/.test(text)) {
    topics.push('updates-patches')
  }
  if (/\b(review|verdict|scored|hands-on|impressions)\b/.test(text) || /\/reviews?\//.test(link)) {
    topics.push('reviews')
  }
  if (/\b(release date|launches|launching|coming to|out now|delayed|delay|release window|early access|beta|demo|preload|pre-load)\b/.test(text)) {
    topics.push('upcoming-releases')
  }
  if (/\b(announce|announced|announces|reveal|revealed|reveals|unveil|unveiled|teaser|trailer|showcase|first look|confirmed)\b/.test(text)) {
    topics.push('announcements')
  }
  if (/\b(gpu|rtx|radeon|geforce|dlss|fsr|frame gen|steam deck|handheld|controller|dualsense|console|ps5 pro|switch 2|vr|headset|fps|benchmark|oled|hardware)\b/.test(text)) {
    topics.push('gaming-tech')
  }
  if (/\b(game awards|summer game fest|tgs|tokyo game show|gamescom|state of play|nintendo direct|xbox showcase|pax|gdc|event|festival|direct)\b/.test(text)) {
    topics.push('events')
  }
  if (/\b(layoff|layoffs|acquisition|acquired|studio|developer|publisher|ceo|funding|revenue|sales|union|shut down|closure|indie dev)\b/.test(text) || source === 'gamesindustry.biz') {
    topics.push('industry-developers')
  }
  if (/\b(controversy|backlash|lawsuit|sued|boycott|microtransaction|loot box|ban|banned|dmca|crunch|fired|criticism)\b/.test(text)) {
    topics.push('controversies')
  }
  if (/\b(mod|modder|speedrun|speedrunner|cosplay|fan-made|community|discord|reddit)\b/.test(text)) {
    topics.push('community')
  }

  return topics.length > 0 ? [...new Set(topics)].slice(0, 3) : ['news']
}

export function extractPlatforms(categories = [], title = '') {
  const catText = (Array.isArray(categories) ? categories : [categories])
    .map((c) => (typeof c === 'object' ? c?.['@_term'] || getText(c) : getText(c)))
    .filter(Boolean)
    .join(' ')

  const fromCats = detectPlatformsFromText(catText)
  if (fromCats.length > 0) return [...new Set(fromCats)]

  const fromTitle = detectPlatformsFromText(title)
  return [...new Set(fromTitle)]
}

export function parseFeedXml(xml, source = '', limit = 20, feedUrl) {
  if (!xml || typeof xml !== 'string') return []
  let parsed
  try {
    parsed = xmlParser.parse(xml)
  } catch {
    return []
  }

  const rssItems = parsed?.rss?.channel?.item || parsed?.['rdf:RDF']?.item || []
  const atomEntries = parsed?.feed?.entry || []
  const rawItems = rssItems.length > 0 ? rssItems : atomEntries

  return rawItems
    .slice(0, limit)
    .map((item) => {
      const title = cleanTitle(getText(item.title), source)
      const link = extractLink(item, source, feedUrl)
      const rawDate =
        getText(item.pubDate) ||
        getText(item.published) ||
        getText(item.updated) ||
        getText(item['dc:date'])
      const publishedAt = normalizeDate(rawDate)
      const rawSummary = getText(item.description) || getText(item.summary)
      const summary = cleanSummary(rawSummary, 160)
      const image = extractImage(item)
      const categories = (Array.isArray(item.category) ? item.category : item.category ? [item.category] : [])
        .map((c) => (typeof c === 'object' ? c?.['@_term'] || getText(c) : getText(c)))
        .filter(Boolean)
      const platforms = extractPlatforms(item.category, title)

      return {
        id: link ? hashId(link) : '',
        title,
        link,
        source,
        publishedAt,
        image,
        summary,
        platforms,
        _categories: categories,
      }
    })
    .filter((article) => article.title && article.link && article.publishedAt)
}

export function parseGamebeeperJson(data, source = 'GameBeeper', limit = 20, feedUrl) {
  if (!data) return []
  let items = []
  if (typeof data === 'string') {
    try {
      items = JSON.parse(data)
    } catch {
      return []
    }
  } else {
    items = data
  }

  const rawList = Array.isArray(items)
    ? items
    : Array.isArray(items?.articles)
    ? items.articles
    : Array.isArray(items?.items)
    ? items.items
    : []

  return rawList
    .slice(0, limit)
    .filter((item) => item && !item.sponsored)
    .map((item) => {
      const rawTitle = item.title || ''
      const itemSource = item.source || source || 'GameBeeper'
      const title = cleanTitle(String(rawTitle), itemSource)
      const rawLink = item.link || item.url || ''
      const link = sanitizeArticleLink(rawLink, itemSource, feedUrl)
      const rawDate =
        item.publishedAt ||
        item.published ||
        item.pubDate ||
        item.date ||
        item.updated
      const publishedAt = normalizeDate(rawDate)
      const rawSummary = item.summary || item.description || ''
      const summary = cleanSummary(rawSummary, 160)
      const rawImage = item.image || item.thumbnail || item.imageUrl || null
      const image = sanitizeHttpsImage(rawImage)
      const platforms = extractPlatforms(
        item.categories || item.tags || item.category || [],
        title
      )

      return {
        id: link ? hashId(link) : '',
        title,
        link,
        source: itemSource,
        publishedAt,
        image,
        summary,
        platforms,
      }
    })
    .filter((article) => article.title && article.link && article.publishedAt)
}

export function isShoppingArticle(article, blocklist = SHOPPING_BLOCKLIST) {
  const haystack = `${article.title || ''} ${article.summary || ''}`.toLowerCase()
  return blocklist.some((pattern) => {
    if (pattern instanceof RegExp) return pattern.test(haystack)
    return haystack.includes(String(pattern).toLowerCase())
  })
}

export function evaluateArticleRelevance(article = {}) {
  const linkLower = String(article.link || '').toLowerCase()
  const title = String(article.title || '')
  const summary = String(article.summary || '')
  const source = String(article.source || '')
  const text = `${title} ${summary}`.toLowerCase()
  const categories = Array.isArray(article._categories) ? article._categories.map((c) => String(c).toLowerCase()) : []

  if (NON_GAMING_URL_PATTERNS.some((pat) => linkLower.includes(pat))) {
    return { keep: false, reason: 'non-gaming-url', gamingScore: 0, nonGamingScore: 5 }
  }
  if (categories.some((cat) => NON_GAMING_CATEGORIES.has(cat.trim()))) {
    return { keep: false, reason: 'non-gaming-category', gamingScore: 0, nonGamingScore: 5 }
  }
  if (isShoppingArticle(article)) {
    return { keep: false, reason: 'shopping-deal', gamingScore: 0, nonGamingScore: 5 }
  }

  const knownGame = findKnownGame(title)
  const platforms = Array.isArray(article.platforms) ? article.platforms : []

  let gamingScore = 0
  if (platforms.length > 0) gamingScore += platforms.length * 2

  const gamingMatches = text.match(
    /\b(video ?games?|games?|gaming|gameplay|patch|patch notes|hotfix|update|dlc|expansion|trailer|esports|tournament|steam|epic games|gog|playstation|ps5|ps4|ps plus|xbox|game pass|nintendo|switch|steam deck|handheld|gpu|rtx|radeon|geforce|dlss|fsr|controller|dualsense|console|vr|release date|remake|remaster|sequel|demo|beta|early access|indie|rpg|fps|mmo|mmorpg|roguelike|developer|studio|publisher|speedrun|mod|mods|quest|boss|multiplayer|co-op|single-player)\b/gi
  )
  if (gamingMatches) {
    gamingScore += Math.min(6, new Set(gamingMatches.map((m) => m.toLowerCase())).size)
  }

  const nonGamingMatches = text.match(
    /\b(movies?|films?|box office|netflix|disney\+|hbo|prime video|apple tv|streaming|season \d+|episode \d+|showrunner|comics?|manga|anime|sci-fi books?|novels?|windows \d+|telnet|linux|ubuntu|assembly os|iphone|android phone|macbook|laptops?|tv deals?|4k tv|headsets?|microphones?|earbuds|wearables?|eeg|hair dye|tcg|trading cards?|board games?|jenga|merch|gundam|action figures?|rerelease|scene cut|deleted scene|avengers|theaters|cinema|mcu|dcu)\b/gi
  )
  const nonGamingScore = nonGamingMatches
    ? new Set(nonGamingMatches.map((m) => m.toLowerCase())).size * 2
    : 0

  // Movie/TV adaptations of game IP are dropped unless strong game signals are present
  const hasExplicitGameSignal =
    platforms.length > 0 ||
    /\b(game|gaming|gameplay|patch|dlc|steam|ps5|xbox|switch|release date|demo|beta|early access|trailer.*game|video game)\b/.test(text)

  if (knownGame && (nonGamingScore === 0 || hasExplicitGameSignal)) {
    gamingScore += 3
  }

  if (MULTI_VERTICAL_SOURCES.has(source) && gamingScore < 1) {
    return { keep: false, reason: 'no-gaming-signal', gamingScore, nonGamingScore }
  }

  if (nonGamingScore > 0 && nonGamingScore >= gamingScore) {
    return { keep: false, reason: 'non-gaming-score', gamingScore, nonGamingScore }
  }

  return { keep: true, reason: 'ok', gamingScore, nonGamingScore }
}

export function isGamingArticle(article) {
  return evaluateArticleRelevance(article).keep
}

export function getSignificantWords(title = '') {
  return String(title)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
}

export function computeTopicKey(title = '') {
  const words = getSignificantWords(title)
  if (words.length === 0) return 'general'
  return [...new Set(words)].slice(0, 6).sort().join('-')
}

export function findKnownGame(title = '') {
  const lower = String(title).toLowerCase()
  for (const [canonicalId, aliases] of KNOWN_GAME_ALIASES) {
    if (aliases.some((alias) => lower.includes(alias))) {
      return canonicalId
    }
  }
  return null
}

function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0
  let intersection = 0
  for (const item of setA) {
    if (setB.has(item)) intersection++
  }
  const union = setA.size + setB.size - intersection
  return union === 0 ? 0 : intersection / union
}

export function deduplicateArticles(articles) {
  const byLink = new Map()
  for (const article of articles) {
    const existing = byLink.get(article.link)
    if (!existing) {
      byLink.set(article.link, article)
    } else if (!existing.image && article.image) {
      byLink.set(article.link, article)
    }
  }

  const deduped = []
  const wordSets = []
  for (const article of byLink.values()) {
    const words = new Set(getSignificantWords(article.title))
    const normTitle = [...words].join(' ')
    const isNearDuplicate = deduped.some((other, idx) => {
      const otherNorm = [...wordSets[idx]].join(' ')
      if (normTitle && normTitle === otherNorm) return true
      return jaccardSimilarity(words, wordSets[idx]) >= 0.85
    })
    if (!isNearDuplicate) {
      deduped.push(article)
      wordSets.push(words)
    }
  }
  return deduped
}

export function clusterAndRankNews(
  rawArticles,
  { now = Date.now(), targetCount = 48, maxPerSource = 6 } = {}
) {
  const maxAgeMs = 7 * 24 * 60 * 60 * 1000
  const recentWindowMs = 72 * 60 * 60 * 1000

  const valid = rawArticles.filter((article) => {
    if (!article?.title || !article?.link || !article?.publishedAt) return false
    const ts = Date.parse(article.publishedAt)
    if (!Number.isFinite(ts)) return false
    const ageMs = now - ts
    if (ageMs < -60 * 60 * 1000 || ageMs > maxAgeMs) return false
    if (!isGamingArticle(article)) return false
    return true
  })

  const unique = deduplicateArticles(valid)

  // Build topic clusters
  const clusters = []
  for (const article of unique) {
    const words = new Set(getSignificantWords(article.title))
    const knownGame = findKnownGame(article.title)

    let matchedCluster = null
    for (const cluster of clusters) {
      if (knownGame && cluster.knownGame && knownGame === cluster.knownGame) {
        matchedCluster = cluster
        break
      }
      if (jaccardSimilarity(words, cluster.words) >= 0.5) {
        matchedCluster = cluster
        break
      }
    }

    if (matchedCluster) {
      matchedCluster.articles.push(article)
      for (const w of words) matchedCluster.words.add(w)
      if (!matchedCluster.knownGame && knownGame) {
        matchedCluster.knownGame = knownGame
        matchedCluster.topicKey = knownGame
      }
    } else {
      clusters.push({
        topicKey: knownGame || computeTopicKey(article.title),
        knownGame,
        words,
        articles: [article],
      })
    }
  }

  // Score each article using cluster's 72h source coverage
  const scored = []
  for (const cluster of clusters) {
    const recentSources = new Set(
      cluster.articles
        .filter((a) => now - Date.parse(a.publishedAt) <= recentWindowMs)
        .map((a) => a.source)
    )
    const coverageCount = Math.max(1, recentSources.size)
    const outlets = [...new Set(cluster.articles.map((a) => a.source).filter(Boolean))]

    for (const article of cluster.articles) {
      const ageMs = Math.max(0, now - Date.parse(article.publishedAt))
      const ageHours = ageMs / 3600000
      const recency = Math.exp(-ageHours / 24) * 4
      let score =
        coverageCount * 3 +
        recency +
        (article.image ? 1 : 0) +
        (article.summary ? 0.5 : 0)

      if (ageHours > 72) {
        score *= 0.4
      }

      const { _categories, ...cleanArticle } = article
      scored.push({
        ...cleanArticle,
        topicKey: cluster.topicKey,
        coverageCount,
        outlets,
        topics: classifyArticleTopics(cleanArticle),
        platformGroups: classifyPlatformGroups(cleanArticle.platforms, cleanArticle),
        stale: ageHours > 72,
        _score: score,
      })
    }
  }

  // Sort by score descending (tie-break: image first, then newer)
  scored.sort((a, b) => {
    if (b._score !== a._score) return b._score - a._score
    if (Boolean(b.image) !== Boolean(a.image)) return b.image ? 1 : -1
    return Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
  })

  const recentPool = scored.filter((a) => !a.stale)
  const stalePool = scored.filter((a) => a.stale)

  const selected = []
  const selectedIds = new Set()
  const topicCounts = new Map()
  const sourceCounts = new Map()

  function canPick(item) {
    if (selectedIds.has(item.id)) return false
    if ((topicCounts.get(item.topicKey) || 0) >= 1) return false
    if ((sourceCounts.get(item.source) || 0) >= maxPerSource) return false
    return true
  }

  function pick(item) {
    selected.push(item)
    selectedIds.add(item.id)
    topicCounts.set(item.topicKey, (topicCounts.get(item.topicKey) || 0) + 1)
    sourceCounts.set(item.source, (sourceCounts.get(item.source) || 0) + 1)
  }

  // Top 5 slots: require image when possible from recent pool
  for (const item of recentPool) {
    if (selected.length >= 5) break
    if (item.image && canPick(item)) pick(item)
  }

  // Fill remaining up to targetCount from recent pool
  for (const item of recentPool) {
    if (selected.length >= targetCount) break
    if (canPick(item)) pick(item)
  }

  // If fewer than targetCount, fill from stale pool (prefer images for top 5 if still under 5)
  if (selected.length < 5) {
    for (const item of stalePool) {
      if (selected.length >= 5) break
      if (item.image && canPick(item)) pick(item)
    }
  }

  for (const item of stalePool) {
    if (selected.length >= targetCount) break
    if (canPick(item)) pick(item)
  }

  selected.sort((a, b) => b._score - a._score)

  // Hero (slot 0) and first trending item (slot 1) must prefer stories with a working image
  for (const targetIdx of [0, 1]) {
    if (selected[targetIdx] && !selected[targetIdx].image) {
      const imgIdx = selected.findIndex((item, idx) => idx > targetIdx && Boolean(item.image))
      if (imgIdx > targetIdx) {
        const [promoted] = selected.splice(imgIdx, 1)
        selected.splice(targetIdx, 0, promoted)
      }
    }
  }

  return selected.map(({ _score, ...article }) => ({
    ...article,
    summary: cleanSummary(article.summary || '', 200),
  }))
}

export async function fetchFeedWithRetry(url, { timeoutMs = 10000, fetchImpl = fetch } = {}) {
  let lastError
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetchImpl(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: controller.signal,
      })
      clearTimeout(timer)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const buffer = await response.arrayBuffer()
      return new TextDecoder('utf-8').decode(buffer)
    } catch (error) {
      clearTimeout(timer)
      lastError = error
    }
  }
  throw lastError
}

export async function collectNewsSnapshot({
  feeds = NEWS_FEEDS,
  now = Date.now(),
  fetchImpl = fetch,
  timeoutMs = 10000,
} = {}) {
  const succeededSources = []
  const failedSources = []

  const results = await Promise.all(
    feeds.map(async (feed) => {
      try {
        if (feed.type === 'json' || feed.url?.endsWith('.json')) {
          const raw = await fetchFeedWithRetry(feed.url, { timeoutMs, fetchImpl })
          const items = parseGamebeeperJson(raw, feed.source || 'GameBeeper', feed.limit || 20, feed.url)
          if (items.length === 0) {
            failedSources.push({ source: feed.source, reason: '0 valid items parsed' })
            return []
          }
          succeededSources.push(feed.source)
          return items
        }
        const xml = await fetchFeedWithRetry(feed.url, { timeoutMs, fetchImpl })
        const items = parseFeedXml(xml, feed.source, feed.limit || 20, feed.url)
        if (items.length === 0) {
          failedSources.push({ source: feed.source, reason: '0 valid items parsed' })
          return []
        }
        succeededSources.push(feed.source)
        return items
      } catch (error) {
        failedSources.push({ source: feed.source, reason: error.message || 'fetch failed' })
        return []
      }
    })
  )

  const articles = clusterAndRankNews(results.flat(), { now, targetCount: 48, maxPerSource: 6 })

  return {
    generatedAt: new Date(now).toISOString(),
    sources: succeededSources,
    failedSources,
    articles,
  }
}
