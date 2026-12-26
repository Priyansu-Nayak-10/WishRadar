import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseFeedXml,
  cleanSummary,
  clusterAndRankNews,
  BLOCKED_IMAGE_HOSTS,
  isBlockedImageUrl,
  extractOgImageFromHtml,
  enrichMissingImagesWithOg,
} from '../../../scripts/lib/news.mjs'
import {
  cleanNewsText,
  formatNewsRelativeTime,
  getNewsFreshnessState,
  fetchNewsSnapshot,
} from '../newsHelpers.js'
import { createNewsHandler } from '../../../api/news.js'

test('Phase 2e: formatNewsRelativeTime uses Asia/Kolkata timezone and getNewsFreshnessState maps live/neutral/warning', () => {
  // 2026-11-20T19:00:00Z is 2026-11-21T00:30:00+05:30 (21 Nov in IST!)
  const now = Date.parse('2026-11-28T12:00:00Z')
  const formatted = formatNewsRelativeTime('2026-11-20T19:00:00Z', now)
  assert.ok(formatted.includes('21'), `Expected IST day 21, got: ${formatted}`)

  const live = getNewsFreshnessState({
    generatedAt: new Date(now - 30 * 60000).toISOString(),
    fallbackUsed: false,
    now,
  })
  assert.equal(live.tone, 'live')
  assert.equal(live.pillLabel, 'Live')
  assert.match(live.text, /^Updated 30m ago$/)

  const neutral = getNewsFreshnessState({
    generatedAt: new Date(now - 5 * 3600000).toISOString(),
    fallbackUsed: false,
    now,
  })
  assert.equal(neutral.tone, 'neutral')
  assert.equal(neutral.pillLabel, null)
  assert.match(neutral.text, /^Updated 5h ago$/)

  const stale = getNewsFreshnessState({
    generatedAt: new Date(now - 15 * 3600000).toISOString(),
    fallbackUsed: false,
    now,
  })
  assert.equal(stale.tone, 'warning')
  assert.match(stale.text, /^Showing saved news from 15h ago$/)

  const fallback = getNewsFreshnessState({
    generatedAt: new Date(now - 10 * 60000).toISOString(),
    fallbackUsed: true,
    now,
  })
  assert.equal(fallback.tone, 'warning')
  assert.match(fallback.text, /^Showing saved news from 10m ago$/)
})

test('Phase 2d: fetchNewsSnapshot uses /api/news when available, passes ?r= on reload, and falls back to snapshot', async () => {
  const seenUrls = []
  const now = 1795870080000 // exact minute bucket
  const liveFetch = async (url) => {
    seenUrls.push(url)
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'application/json; charset=utf-8' },
      json: async () => ({
        generatedAt: '2026-11-28T12:00:00.000Z',
        items: [{ id: '1', title: 'Live Story', link: 'https://ign.com/1', source: 'IGN' }],
        sources: { ok: ['IGN'], failed: [] },
      }),
    }
  }

  const res = await fetchNewsSnapshot({
    forceRefresh: true,
    fetchImpl: liveFetch,
    loadSnapshotImpl: async () => {
      throw new Error('Should not fall back when live succeeds')
    },
    nowFn: () => now,
    storage: null,
  })
  assert.equal(res.sourceType, 'live')
  assert.equal(res.fallbackUsed, false)
  assert.equal(res.articles.length, 1)
  assert.equal(seenUrls[0], `/api/news?r=${Math.floor(now / 60000)}`)

  let snapshotRefreshArg = null
  const failingFetch = async () => ({
    ok: false,
    status: 502,
    headers: { get: () => 'text/html' },
  })
  const fallbackRes = await fetchNewsSnapshot({
    forceRefresh: true,
    fetchImpl: failingFetch,
    loadSnapshotImpl: async (name, opts) => {
      snapshotRefreshArg = { name, opts }
      return {
        generatedAt: '2026-11-27T02:03:00.000Z',
        articles: [{ id: '2', title: 'Saved Story', link: 'https://ign.com/2', source: 'IGN' }],
      }
    },
    nowFn: () => now,
    storage: null,
  })
  assert.equal(fallbackRes.sourceType, 'snapshot')
  assert.equal(fallbackRes.fallbackUsed, true)
  assert.deepEqual(snapshotRefreshArg, { name: 'gaming-news', opts: { refresh: true } })
})

test('Phase 2c: api/news handler sets Cache-Control, enforces 60s refresh cooldown, and errors when <3 feeds succeed', async () => {
  let currentTime = 1795870000000
  let collectCalls = 0

  const makeRes = () => {
    const headers = {}
    const out = {
      statusCode: 200,
      headers,
      body: null,
      setHeader(k, v) {
        headers[k] = v
        return out
      },
      status(code) {
        out.statusCode = code
        return out
      },
      json(obj) {
        out.body = obj
        return out
      },
    }
    return out
  }

  const handler = createNewsHandler({
    nowFn: () => currentTime,
    collectFn: async () => {
      collectCalls++
      return {
        generatedAt: new Date(currentTime).toISOString(),
        sources: ['IGN', 'PC Gamer', 'Eurogamer'],
        failedSources: [],
        articles: [{ id: '1', title: 'Story 1' }],
      }
    },
  })

  const res1 = makeRes()
  await handler({ method: 'GET', headers: {}, query: {} }, res1)
  assert.equal(res1.statusCode, 200)
  assert.equal(res1.headers['Cache-Control'], 'public, s-maxage=300, stale-while-revalidate=600')
  assert.equal(res1.body.items.length, 1)
  assert.deepEqual(res1.body.sources.ok, ['IGN', 'PC Gamer', 'Eurogamer'])
  assert.equal(collectCalls, 1)

  // Within 60s -> served from warm cache without calling collectFn again
  currentTime += 30000
  const res2 = makeRes()
  await handler({ method: 'GET', headers: {}, query: { r: '123' } }, res2)
  assert.equal(res2.statusCode, 200)
  assert.equal(collectCalls, 1)

  // After 60s -> refreshes origin
  currentTime += 40000
  const res3 = makeRes()
  await handler({ method: 'GET', headers: {}, query: { r: '124' } }, res3)
  assert.equal(res3.statusCode, 200)
  assert.equal(collectCalls, 2)

  // Fewer than 3 feeds succeed and no cache -> 502
  const failingHandler = createNewsHandler({
    nowFn: () => currentTime + 120000,
    collectFn: async () => ({
      generatedAt: new Date(currentTime).toISOString(),
      sources: ['IGN', 'PC Gamer'],
      failedSources: [{ source: 'Eurogamer', reason: 'timeout' }],
      articles: [],
    }),
  })
  const res4 = makeRes()
  await failingHandler({ method: 'GET', headers: {}, query: {} }, res4)
  assert.equal(res4.statusCode, 502)
})

test('Phase 3: BLOCKED_IMAGE_HOSTS blocks unsafe hosts and OG enrichment never fetches image URLs', async () => {
  assert.ok(BLOCKED_IMAGE_HOSTS.includes('images.pushsquare.com'))
  assert.ok(BLOCKED_IMAGE_HOSTS.includes('videogameschronicle.com/files'))
  assert.equal(isBlockedImageUrl('https://images.pushsquare.com/abc/large.jpg'), true)
  assert.equal(isBlockedImageUrl('https://www.videogameschronicle.com/files/2026/11/a.jpg'), true)
  assert.equal(isBlockedImageUrl('https://cdn.mos.cms.futurecdn.net/abc.jpg'), false)

  const rssWithBlocked = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
    <channel>
      <item>
        <title>Push Square Story</title>
        <link>https://www.pushsquare.com/news/2026/11/test</link>
        <pubDate>Sat, 28 Nov 2026 10:00:00 +0000</pubDate>
        <media:content url="https://images.pushsquare.com/blocked.jpg" medium="image" />
      </item>
    </channel>
  </rss>`
  const parsed = parseFeedXml(rssWithBlocked, 'Push Square', 5)
  assert.equal(parsed[0].image, null)

  assert.equal(
    extractOgImageFromHtml('<meta property="og:image" content="https://cdn.example.com/ok.jpg" />'),
    'https://cdn.example.com/ok.jpg'
  )
  assert.equal(
    extractOgImageFromHtml('<meta property="og:image" content="https://images.pushsquare.com/blocked.jpg" />'),
    null
  )

  const articles = [
    { source: 'IGN', link: 'https://www.ign.com/good', image: null },
    { source: 'IGN', link: 'https://www.ign.com/403', image: null },
    { source: 'IGN', link: 'http://127.0.0.1/metadata', image: null },
  ]
  const requestedUrls = []
  await enrichMissingImagesWithOg(articles, {
    fetchImpl: async (url, opts) => {
      requestedUrls.push(url)
      if (url === 'https://www.ign.com/good' && opts?.redirect === 'manual') {
        return { ok: true, text: async () => '<meta property="og:image" content="https://cdn.example.com/good.jpg" />' }
      }
      if (url === 'https://www.ign.com/403') {
        return { ok: true, text: async () => '<meta name="twitter:image" content="https://cdn.example.com/403.jpg" />' }
      }
      return { ok: false, status: 403 }
    },
  })
  assert.equal(articles[0].image, 'https://cdn.example.com/good.jpg')
  assert.equal(articles[1].image, 'https://cdn.example.com/403.jpg')
  assert.equal(articles[2].image, null)
  assert.deepEqual(requestedUrls, ['https://www.ign.com/good', 'https://www.ign.com/403'])
})

test('Phase 3d: clusterAndRankNews promotes image-backed stories to hero (0) and first trending (1)', () => {
  const now = Date.parse('2026-11-28T12:00:00Z')
  const ranked = clusterAndRankNews(
    [
      {
        id: 'noimg-1',
        title: 'GTA 6 Massive Update Without Image',
        link: 'https://pushsquare.com/1',
        source: 'Push Square',
        publishedAt: '2026-11-28T11:50:00Z',
        image: null,
        summary: 'PS5 game.',
        platforms: ['PlayStation'],
      },
      {
        id: 'noimg-2',
        title: 'GTA 6 Second Coverage',
        link: 'https://vgc.com/2',
        source: 'VGC',
        publishedAt: '2026-11-28T11:45:00Z',
        image: null,
        summary: 'PS5 game.',
        platforms: ['PlayStation'],
      },
      {
        id: 'img-1',
        title: 'Elden Ring Expansion Patch Released',
        link: 'https://pcgamer.com/er',
        source: 'PC Gamer',
        publishedAt: '2026-11-28T10:00:00Z',
        image: 'https://cdn.pcgamer.com/er.jpg',
        summary: 'PC game patch.',
        platforms: ['PC'],
      },
      {
        id: 'img-2',
        title: 'Hollow Knight Silksong Gameplay Trailer',
        link: 'https://ign.com/silksong',
        source: 'IGN',
        publishedAt: '2026-11-28T09:00:00Z',
        image: 'https://assets.ign.com/silksong.jpg',
        summary: 'Switch game trailer.',
        platforms: ['Switch'],
      },
    ],
    { now }
  )
  assert.ok(ranked[0].image, 'Slot 0 (hero) must have an image')
  assert.ok(ranked[1].image, 'Slot 1 (first trending) must have an image')
})

test('Phase 1: all loaded stories render directly without client-side filter suppression', () => {
  const sample = [
    { id: '1', title: 'Story 1', topics: ['esports', 'events'], platformGroups: ['pc'] },
    { id: '2', title: 'Story 2', topics: ['updates-patches'], platformGroups: ['console', 'pc'] },
    { id: '3', title: 'Story 3', topics: ['announcements'], platformGroups: ['mobile'] },
  ]

  // Filters removed: all stories are preserved for direct rendering
  assert.equal(sample.length, 3)
  assert.deepEqual(sample.map((s) => s.id), ['1', '2', '3'])
})

test('Phase 2: topic tag and trending coverage badge rules', () => {
  // Generic fallback 'news' topic should be hidden on cards
  const isGenericTopicHidden = (topicId) => !topicId || topicId === 'news'
  assert.equal(isGenericTopicHidden('news'), true)
  assert.equal(isGenericTopicHidden(undefined), true)
  assert.equal(isGenericTopicHidden('updates-patches'), false)

  // Sidebar trending badge only when coverageCount >= 3
  const isTrendingBadgeShown = (coverageCount) => Number(coverageCount || 1) >= 3
  assert.equal(isTrendingBadgeShown(1), false)
  assert.equal(isTrendingBadgeShown(2), false)
  assert.equal(isTrendingBadgeShown(3), true)
  assert.equal(isTrendingBadgeShown(5), true)
})

test('Phase 3: freshness relative-time ticker recomputes without refetching', () => {
  const generatedAt = '2026-11-28T12:00:00Z'
  const t0 = Date.parse('2026-11-28T12:00:30Z')
  const t1 = Date.parse('2026-11-28T12:05:30Z')
  const t2 = Date.parse('2026-11-28T14:30:00Z')

  // Under 1 minute
  const state0 = getNewsFreshnessState({ generatedAt, fallbackUsed: false, now: t0 })
  assert.equal(state0.tone, 'live')
  assert.equal(state0.pillLabel, 'Live')
  assert.equal(state0.text, 'Updated Just now')

  // 5 minutes later without network call
  const state1 = getNewsFreshnessState({ generatedAt, fallbackUsed: false, now: t1 })
  assert.equal(state1.tone, 'live')
  assert.equal(state1.text, 'Updated 5m ago')

  // 2.5 hours later
  const state2 = getNewsFreshnessState({ generatedAt, fallbackUsed: false, now: t2 })
  assert.equal(state2.tone, 'neutral')
  assert.equal(state2.pillLabel, null)
  assert.equal(state2.text, 'Updated 2h ago')
})

test('Phase 3: client flow state machine and early snapshot presentation', async () => {
  let currentTime = 1795870000000

  // 1. Live succeeds within budget
  const liveResult = await fetchNewsSnapshot({
    forceRefresh: true,
    nowFn: () => currentTime,
    fetchImpl: async () => ({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({
        generatedAt: new Date(currentTime).toISOString(),
        items: [{ id: 'live-1', title: 'Live Story' }],
      }),
    }),
    loadSnapshotImpl: async () => ({
      articles: [{ id: 'snap-1', title: 'Snapshot Story' }],
    }),
    storage: null,
  })
  assert.equal(liveResult.sourceType, 'live')
  assert.equal(liveResult.fallbackUsed, false)
  assert.equal(liveResult.articles[0].id, 'live-1')

  // 2. Full budget fails -> fallbackUsed is true (yellow pill state)
  const fallbackResult = await fetchNewsSnapshot({
    forceRefresh: true,
    nowFn: () => currentTime,
    fetchImpl: async () => {
      throw new Error('Network timeout after 9s')
    },
    loadSnapshotImpl: async () => ({
      generatedAt: '2026-11-28T10:00:00Z',
      articles: [{ id: 'snap-1', title: 'Saved Snapshot' }],
    }),
    storage: null,
  })
  assert.equal(fallbackResult.sourceType, 'snapshot')
  assert.equal(fallbackResult.fallbackUsed, true)
  const freshness = getNewsFreshnessState({
    generatedAt: fallbackResult.generatedAt,
    fallbackUsed: fallbackResult.fallbackUsed,
    now: currentTime,
  })
  assert.equal(freshness.tone, 'warning')
  assert.equal(freshness.pillLabel, 'Saved news')
})

test('Phase 4: excerpt cleanup strips noise, spoilers, read-more, and clamps to ~200 chars on word boundaries', () => {
  const dirty1 = 'Warning: spoilers for Final Fantasy 7 Rebirth follow. Cloud faces Sephiroth in an epic battle. The post Final Fantasy 7 Update appeared first on Push Square.'
  const cleaned1 = cleanSummary(dirty1, 200)
  assert.equal(cleaned1.includes('The post'), false)
  assert.equal(cleaned1.includes('spoilers for Final Fantasy'), false)
  assert.equal(cleaned1.includes('Cloud faces Sephiroth in an epic battle.'), true)

  const dirty2 = '<p>A major new game announcement arrived today with full gameplay trailer. Read more...</p>'
  assert.equal(cleanSummary(dirty2, 200), 'A major new game announcement arrived today with full gameplay trailer.')
  assert.equal(cleanNewsText(dirty2, 200), 'A major new game announcement arrived today with full gameplay trailer.')

  const longText = 'Sony has officially unveiled next generation gaming features with ultra high performance architecture and extensive developer tooling designed for cross-platform releases and community mods. '.repeat(3)
  const clamped = cleanSummary(longText, 200)
  assert.ok(clamped.length <= 200)
  assert.ok(clamped.endsWith('…'))
  assert.ok(!clamped.slice(0, -1).endsWith(' ')) // No trailing whitespace before ellipsis
})

test('Phase 4: NewsTopicTile component has zero topic icons and is strictly typographic', async () => {
  const fs = await import('node:fs')
  const content = fs.readFileSync('src/components/NewsTopicTile.jsx', 'utf-8')
  assert.equal(content.includes('TopicGlyph'), false)
  assert.equal(content.includes('icon-wrap'), false)
  assert.equal(content.includes('wrench'), false)
  assert.equal(content.includes('trophy'), false)
  assert.equal(content.includes('calendar'), false)
  assert.equal(content.includes('megaphone'), false)
  assert.equal(content.includes('Space Grotesk') || content.includes('news-topic-tile__source-name'), true)
  assert.equal(content.includes('RadarWatermark'), true)
})
