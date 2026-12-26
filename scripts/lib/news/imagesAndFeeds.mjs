import { XMLParser } from 'fast-xml-parser'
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

import {
  USER_AGENT,
  NEWS_FEEDS,
  decodeHtmlEntities,
  cleanTitle,
  cleanSummary,
  hashId,
  normalizeDate,
  stripTrackingParams,
} from './constantsAndText.mjs'

const NEWS_FEED_HOSTS = new Map(
  NEWS_FEEDS.map((feed) => [feed.source.toLowerCase(), new URL(feed.url).hostname.toLowerCase().replace(/^www\./, '')])
)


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
