import { loadSnapshot } from './snapshots.js'

export const NEWS_CACHE_KEY = 'wishradar_gaming_news_v2'
export const NEWS_CACHE_TTL_MS = 10 * 60 * 1000

export function readNewsCache(storage = typeof sessionStorage !== 'undefined' ? sessionStorage : null, now = Date.now()) {
  if (!storage) return null
  try {
    const raw = storage.getItem(NEWS_CACHE_KEY)
    if (raw) {
      const cached = JSON.parse(raw)
      if (
        cached?.data &&
        Array.isArray(cached.data.articles) &&
        cached.data.articles.length > 0 &&
        now - cached.time < NEWS_CACHE_TTL_MS
      ) {
        return cached.data
      }
    }
  } catch {
    // Ignore storage parse errors
  }
  return null
}

export function writeNewsCache(data, storage = typeof sessionStorage !== 'undefined' ? sessionStorage : null, now = Date.now()) {
  if (!storage || !data) return
  try {
    storage.setItem(NEWS_CACHE_KEY, JSON.stringify({ time: now, data }))
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchLiveNews({
  forceRefresh = false,
  fetchImpl = fetch,
  nowFn = () => Date.now(),
  timeoutMs = 9000,
} = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const minuteBucket = Math.floor(nowFn() / 60000)
    const apiUrl = forceRefresh ? `/api/news?r=${minuteBucket}` : '/api/news'
    const response = await fetchImpl(apiUrl, { signal: controller.signal })
    const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase()
    if (!response.ok || !contentType.includes('application/json')) {
      throw new Error(`Live news unavailable (${response.status})`)
    }
    const livePayload = await response.json()
    const liveArticles = Array.isArray(livePayload?.items)
      ? livePayload.items
      : Array.isArray(livePayload?.articles)
        ? livePayload.articles
        : []
    if (liveArticles.length === 0) {
      throw new Error('Live news payload empty')
    }
    return {
      generatedAt: livePayload.generatedAt || new Date(nowFn()).toISOString(),
      sources: livePayload.sources || { ok: [], failed: [] },
      articles: liveArticles,
      sourceType: 'live',
      fallbackUsed: false,
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchNewsSnapshot({
  forceRefresh = false,
  fetchImpl = fetch,
  loadSnapshotImpl = loadSnapshot,
  nowFn = () => Date.now(),
  storage = typeof sessionStorage !== 'undefined' ? sessionStorage : null,
  timeoutMs = 9000,
} = {}) {
  if (!forceRefresh) {
    const cached = readNewsCache(storage, nowFn())
    if (cached) return cached
  }

  let data = null
  let sourceType = 'live'
  let fallbackUsed = false

  try {
    data = await fetchLiveNews({ forceRefresh, fetchImpl, nowFn, timeoutMs })
  } catch {
    sourceType = 'snapshot'
    fallbackUsed = true
    const snapshotData = await loadSnapshotImpl('gaming-news', { refresh: forceRefresh })
    if (!snapshotData || !Array.isArray(snapshotData.articles) || snapshotData.articles.length === 0) {
      throw new Error('News snapshot is empty or invalid')
    }
    data = {
      ...snapshotData,
      sourceType,
      fallbackUsed,
    }
  }

  writeNewsCache(data, storage, nowFn())

  return data
}

export const NEWS_TOPIC_STYLE_MAP = {
  announcements: { label: 'Announcements', color: '--c-topic-announcements', soft: '--c-topic-announcements-soft', border: '--c-topic-announcements-border' },
  'upcoming-releases': { label: 'Upcoming releases', color: '--c-topic-upcoming', soft: '--c-topic-upcoming-soft', border: '--c-topic-upcoming-border' },
  'updates-patches': { label: 'Updates & patches', color: '--c-topic-updates', soft: '--c-topic-updates-soft', border: '--c-topic-updates-border' },
  reviews: { label: 'Reviews', color: '--c-topic-reviews', soft: '--c-topic-reviews-soft', border: '--c-topic-reviews-border' },
  esports: { label: 'Esports', color: '--c-topic-esports', soft: '--c-topic-esports-soft', border: '--c-topic-esports-border' },
  'gaming-tech': { label: 'Gaming tech', color: '--c-topic-tech', soft: '--c-topic-tech-soft', border: '--c-topic-tech-border' },
  'rumours-leaks': { label: 'Rumours & leaks', color: '--c-topic-rumours', soft: '--c-topic-rumours-soft', border: '--c-topic-rumours-border' },
  events: { label: 'Events', color: '--c-topic-events', soft: '--c-topic-events-soft', border: '--c-topic-events-border' },
  'industry-developers': { label: 'Developers', color: '--c-topic-industry', soft: '--c-topic-industry-soft', border: '--c-topic-industry-border' },
  controversies: { label: 'Controversies', color: '--c-topic-controversies', soft: '--c-topic-controversies-soft', border: '--c-topic-controversies-border' },
  community: { label: 'Community', color: '--c-topic-community', soft: '--c-topic-community-soft', border: '--c-topic-community-border' },
  news: { label: 'News', color: '--c-topic-news', soft: '--c-topic-news-soft', border: '--c-topic-news-border' },
}

export function cleanNewsText(value = '', maxLength = 0) {
  let text = String(value || '')
    .replace(/Â·/g, '·')
    .replace(/â€™/g, "'")
    .replace(/â€˜/g, "'")
    .replace(/â€œ/g, '"')
    .replace(/â€\u009d|â€/g, '"')
    .replace(/â€“/g, '–')
    .replace(/â€”/g, '—')
    .replace(/â€¦/g, '…')
    .replace(/<[^>]+>/g, ' ')
    .replace(/The post[\s\S]*appeared first on[\s\S]*$/i, '')
    .replace(/Warning:\s*spoilers[\s\S]*?(?:follow|ahead)[\s\S]*?[.!?]/gi, '')
    .replace(/(?:\[?\b(?:Read more|Read full article|Read the full article|Continue reading|Source:[\s\S]*)\b\]?[.…\s]*)$/i, '')
    .replace(/^(?:Source:\s*)/i, '')
    .replace(/\s+/g, ' ')
    .trim()

  if (maxLength > 0 && text.length > maxLength) {
    const sliced = text.slice(0, maxLength - 1)
    const lastSpace = sliced.lastIndexOf(' ')
    const cut = lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced
    return `${cut.replace(/[.,;:\-–—\s]+$/, '')}…`
  }

  return text
}

export function formatNewsRelativeTime(value, now = Date.now()) {
  if (!value) return ''
  const date = new Date(value)
  const ts = date.getTime()
  if (Number.isNaN(ts)) return ''

  const diffMs = Math.max(0, now - ts)
  const minutes = Math.floor(diffMs / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`

  const days = Math.floor(hours / 24)
  if (days === 1) return 'Yesterday'
  if (days <= 3) return `${days}d ago`

  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

export function getSnapshotAgeHours(generatedAt, now = Date.now()) {
  if (!generatedAt) return 0
  const ts = Date.parse(generatedAt)
  if (!Number.isFinite(ts)) return 0
  return Math.max(0, (now - ts) / 3600000)
}

export function getNewsFreshnessState({ generatedAt, fallbackUsed = false, now = Date.now() } = {}) {
  const ageHours = getSnapshotAgeHours(generatedAt, now)
  const relativeTime = generatedAt ? formatNewsRelativeTime(generatedAt, now) : ''

  if (fallbackUsed || (generatedAt && ageHours > 12)) {
    return {
      tone: 'warning',
      pillLabel: 'Saved news',
      text: relativeTime ? `Showing saved news from ${relativeTime}` : 'Showing saved news',
      showReload: true,
    }
  }

  if (generatedAt && ageHours < 2) {
    return {
      tone: 'live',
      pillLabel: 'Live',
      text: relativeTime ? `Updated ${relativeTime}` : 'Updated just now',
      showReload: true,
    }
  }

  return {
    tone: 'neutral',
    pillLabel: null,
    text: relativeTime ? `Updated ${relativeTime}` : '',
    showReload: true,
  }
}

export const NEWS_FEATURED_COUNT = 1
export const NEWS_TRENDING_COUNT = 3
export const NEWS_LATEST_COUNT = 12
export const NEWS_TOTAL_COUNT = NEWS_FEATURED_COUNT + NEWS_TRENDING_COUNT + NEWS_LATEST_COUNT

/**
 * Selects up to 16 unique newest stories (1 featured + 3 trending + 12 latest)
 * without duplicating any story across buckets.
 */
export function selectNewsBuckets(articles = []) {
  if (!Array.isArray(articles) || articles.length === 0) {
    return { featured: null, trending: [], latest: [], total: 0 }
  }

  const seen = new Set()
  const unique = []
  for (const item of articles) {
    if (!item || typeof item !== 'object') continue
    const key = String(item.id || item.link || item.title || '').trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    unique.push(item)
  }

  const capped = unique.slice(0, NEWS_TOTAL_COUNT)
  const featured = capped[0] || null
  const trending = capped.slice(NEWS_FEATURED_COUNT, NEWS_FEATURED_COUNT + NEWS_TRENDING_COUNT)
  const latest = capped.slice(
    NEWS_FEATURED_COUNT + NEWS_TRENDING_COUNT,
    NEWS_TOTAL_COUNT
  )

  return {
    featured,
    trending,
    latest,
    total: (featured ? 1 : 0) + trending.length + latest.length,
  }
}


