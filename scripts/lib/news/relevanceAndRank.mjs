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

import {
  USER_AGENT,
  NEWS_FEEDS,
  MULTI_VERTICAL_SOURCES,
  NON_GAMING_URL_PATTERNS,
  NON_GAMING_CATEGORIES,
  SHOPPING_BLOCKLIST,
  cleanSummary,
} from './constantsAndText.mjs'
import {
  classifyArticleTopics,
  classifyPlatformGroups,
  parseFeedXml,
  parseGamebeeperJson,
} from './imagesAndFeeds.mjs'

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
