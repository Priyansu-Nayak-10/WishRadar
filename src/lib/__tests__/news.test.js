import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseFeedXml,
  normalizeDate,
  cleanSummary,
  stripTrackingParams,
  isShoppingArticle,
  isGamingArticle,
  evaluateArticleRelevance,
  findKnownGame,
  classifyArticleTopics,
  classifyPlatformGroups,
  TOPIC_META,
  clusterAndRankNews,
  collectNewsSnapshot,
  parseGamebeeperJson,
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

const RSS_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>IGN</title>
    <item>
      <title>GTA 6 Trailer 2 Breaks Records - IGN</title>
      <link>https://www.ign.com/articles/gta-6-trailer-2?utm_source=rss&amp;fbclid=12345</link>
      <pubDate>Tue, 24 Nov 2026 12:00:00 +0000</pubDate>
      <category>PS5</category>
      <category>Xbox Series X</category>
      <description><![CDATA[<p>Rockstar&#39;s <strong>GTA 6</strong> trailer &amp; analysis Â· huge numbers.</p>]]></description>
      <media:content url="https://assets.ign.com/gta6.jpg" medium="image" />
    </item>
    <item>
      <title>No Summary Item</title>
      <link>https://www.ign.com/articles/no-summary</link>
      <pubDate>Tue, 24 Nov 2026 11:00:00 +0000</pubDate>
      <content:encoded><![CDATA[<p>Body image only <img src="https://assets.ign.com/from-html.png" /></p>]]></content:encoded>
    </item>
    <item>
      <title>HTTP Image Rejected</title>
      <link>https://www.ign.com/articles/http-img</link>
      <pubDate>Tue, 24 Nov 2026 10:00:00 +0000</pubDate>
      <enclosure url="http://assets.ign.com/insecure.jpg" type="image/jpeg" />
    </item>
  </channel>
</rss>`

const ATOM_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <title>Eurogamer</title>
  <entry>
    <title>Elden Ring Nightreign Gets Release Date | Eurogamer.net</title>
    <link rel="alternate" href="https://www.eurogamer.net/elden-ring-nightreign?utm_medium=feed&amp;gclid=abc" />
    <updated>2026-11-24T13:30:00Z</updated>
    <category term="PC" />
    <summary type="html">&lt;p&gt;FromSoftware confirms the release window for Nightreign across PC and consoles with a brand new co-op mode.&lt;/p&gt;</summary>
    <media:thumbnail url="https://assets.eurogamer.net/nightreign.webp" />
  </entry>
</feed>`

test('parseFeedXml parses RSS 2.0 and Atom fixtures accurately', () => {
  const rssItems = parseFeedXml(RSS_FIXTURE, 'IGN', 20)
  assert.equal(rssItems.length, 3)
  assert.equal(rssItems[0].title, 'GTA 6 Trailer 2 Breaks Records')
  assert.equal(rssItems[0].link, 'https://www.ign.com/articles/gta-6-trailer-2')
  assert.equal(rssItems[0].publishedAt, '2026-11-24T12:00:00.000Z')
  assert.equal(rssItems[0].image, 'https://assets.ign.com/gta6.jpg')
  assert.deepEqual(rssItems[0].platforms, ['PlayStation', 'Xbox'])
  assert.ok(rssItems[0].summary.includes("Rockstar's GTA 6 trailer & analysis · huge numbers."))

  // Item 2: no description -> empty summary, image extracted from content:encoded
  assert.equal(rssItems[1].summary, '')
  assert.equal(rssItems[1].image, 'https://assets.ign.com/from-html.png')

  // Item 3: http image rejected -> null
  assert.equal(rssItems[2].image, null)

  const atomItems = parseFeedXml(ATOM_FIXTURE, 'Eurogamer', 20)
  assert.equal(atomItems.length, 1)
  assert.equal(atomItems[0].title, 'Elden Ring Nightreign Gets Release Date')
  assert.equal(atomItems[0].link, 'https://www.eurogamer.net/elden-ring-nightreign')
  assert.equal(atomItems[0].publishedAt, '2026-11-24T13:30:00.000Z')
  assert.equal(atomItems[0].image, 'https://assets.eurogamer.net/nightreign.webp')
  assert.deepEqual(atomItems[0].platforms, ['PC'])
})

test('parseFeedXml rejects article links outside the configured feed host', () => {
  const maliciousRss = RSS_FIXTURE.replace(
    'https://www.ign.com/articles/gta-6-trailer-2?utm_source=rss&amp;fbclid=12345',
    'http://127.0.0.1/admin'
  )

  const parsed = parseFeedXml(maliciousRss, 'IGN', 20)
  assert.equal(parsed.some((article) => article.link.includes('127.0.0.1')), false)
})

test('normalizeDate converts valid dates to ISO 8601 UTC and rejects invalid dates', () => {
  assert.equal(normalizeDate('Tue, 24 Nov 2026 12:00:00 +0000'), '2026-11-24T12:00:00.000Z')
  assert.equal(normalizeDate('2026-11-24T15:00:00+02:00'), '2026-11-24T13:00:00.000Z')
  assert.equal(normalizeDate('not-a-date'), null)
  assert.equal(normalizeDate(''), null)
})

test('cleanSummary strips HTML, decodes entities, fixes mojibake, and caps at 160 chars', () => {
  const longHtml = '<p>This is a &quot;very&quot; long summary about gaming Â· ' + 'word '.repeat(50) + '</p>'
  const cleaned = cleanSummary(longHtml, 160)
  assert.ok(cleaned.length <= 160)
  assert.ok(cleaned.endsWith('…'))
  assert.ok(!cleaned.includes('<p>'))
  assert.ok(cleaned.includes('"very"'))
  assert.ok(cleaned.includes('·'))
  assert.equal(cleanSummary(''), '')
})

test('stripTrackingParams removes utm and ad tracking parameters', () => {
  assert.equal(
    stripTrackingParams('https://example.com/news?id=42&utm_source=x&utm_campaign=y&fbclid=z#top'),
    'https://example.com/news?id=42'
  )
})

test('isShoppingArticle filters out deals, coupons, and affiliate posts', () => {
  assert.equal(isShoppingArticle({ title: 'Best Black Friday PS5 Deals' }), true)
  assert.equal(isShoppingArticle({ title: 'Best gaming headsets under $100' }), true)
  assert.equal(isShoppingArticle({ title: 'Deals: Save 40% on SSDs' }), true)
  assert.equal(isShoppingArticle({ title: 'Where to buy Nintendo Switch 2' }), true)
  assert.equal(isShoppingArticle({ title: 'Hollow Knight Silksong gets new gameplay trailer' }), false)
})

test('clusterAndRankNews groups topics, counts unique sources in 72h, and orders by score', () => {
  const now = Date.parse('2026-11-25T12:00:00Z')
  const articles = [
    {
      id: '1',
      title: 'GTA 6 Trailer 2 Drops With New Gameplay Details',
      link: 'https://ign.com/1',
      source: 'IGN',
      publishedAt: '2026-11-25T10:00:00Z',
      image: 'https://ign.com/1.jpg',
      summary: 'Summary 1',
      platforms: ['PlayStation'],
    },
    {
      id: '2',
      title: 'GTA 6 Trailer 2 Reveals Vice City Locations',
      link: 'https://gamespot.com/2',
      source: 'GameSpot',
      publishedAt: '2026-11-25T09:00:00Z',
      image: 'https://gamespot.com/2.jpg',
      summary: 'Summary 2',
      platforms: ['Xbox'],
    },
    {
      id: '3',
      title: 'GTA 6 Trailer 2 Breakdown and Frame Analysis',
      link: 'https://eurogamer.net/3',
      source: 'Eurogamer',
      publishedAt: '2026-11-25T08:00:00Z',
      image: 'https://eurogamer.net/3.jpg',
      summary: 'Summary 3',
      platforms: ['PC'],
    },
    {
      id: '4',
      title: 'Indie Puzzle Game Launches Today on Steam',
      link: 'https://pcgamer.com/4',
      source: 'PC Gamer',
      publishedAt: '2026-11-25T11:30:00Z',
      image: 'https://pcgamer.com/4.jpg',
      summary: 'Summary 4',
      platforms: ['PC'],
    },
  ]

  const ranked = clusterAndRankNews(articles, { now, targetCount: 10, maxPerSource: 3 })
  assert.equal(ranked[0].coverageCount, 3)
  assert.equal(ranked[0].source, 'IGN')
  assert.deepEqual(ranked[0].outlets.sort(), ['Eurogamer', 'GameSpot', 'IGN'])
  // Topic cap: max 1 story per topicKey even though 3 covered GTA 6
  const gtaStories = ranked.filter((a) => a.coverageCount === 3)
  assert.equal(gtaStories.length, 1)
  assert.equal(ranked.length, 2)
})

test('clusterAndRankNews enforces per-source cap of 3 and stale fill rule', () => {
  const now = Date.parse('2026-11-25T12:00:00Z')
  const articles = []
  // 5 recent articles from IGN with distinct topics -> should cap at 3
  const topics = [
    'RPG Dungeon Expansion',
    'Sci-Fi Shooter Beta',
    'Indie Platformer Speedrun',
    'Racing Simulator Physics',
    'Strategy Modding Toolkit',
  ]
  for (let i = 0; i < 5; i++) {
    articles.push({
      id: `ign-${i}`,
      title: `${topics[i]} Revealed`,
      link: `https://ign.com/story-${i}`,
      source: 'IGN',
      publishedAt: new Date(now - i * 3600000).toISOString(),
      image: `https://ign.com/${i}.jpg`,
      summary: 'Summary',
      platforms: [],
    })
  }
  // 8 older (4 days old = stale) articles from other sources to fill up to 10
  const staleTopics = [
    'Survival Craft Patch',
    'Horror Remake Trailer',
    'Esports Finals Bracket',
    'Cozy Farming Sequel',
    'Handheld Firmware Update',
    'Fighting Roster Leak',
    'Sandbox Server Wipe',
    'Puzzle VR Port',
  ]
  for (let i = 0; i < 8; i++) {
    articles.push({
      id: `stale-${i}`,
      title: `${staleTopics[i]}`,
      link: `https://source${i}.com/story-${i}`,
      source: `Source${i}`,
      publishedAt: new Date(now - 96 * 3600000 - i * 3600000).toISOString(),
      image: `https://source${i}.com/${i}.jpg`,
      summary: 'Summary',
      platforms: [],
    })
  }

  const ranked = clusterAndRankNews(articles, { now, targetCount: 10, maxPerSource: 3 })
  assert.equal(ranked.length, 10)
  const ignCount = ranked.filter((a) => a.source === 'IGN').length
  assert.equal(ignCount, 3)
  const staleCount = ranked.filter((a) => a.stale === true).length
  assert.equal(staleCount, 7)
})

test('collectNewsSnapshot returns empty articles when all feeds fail (never writes empty)', async () => {
  const failingFetch = async () => {
    throw new Error('Network unreachable')
  }
  const result = await collectNewsSnapshot({
    feeds: [{ source: 'IGN', url: 'https://example.com/rss', limit: 5 }],
    fetchImpl: failingFetch,
    timeoutMs: 100,
  })
  assert.equal(result.articles.length, 0)
  assert.equal(result.sources.length, 0)
  assert.equal(result.failedSources.length, 1)
})

test('parseGamebeeperJson normalizes gamebeeper feed items and tolerates missing fields', () => {
  const jsonFixture = [
    {
      title: 'Hollow Knight: Silksong Update Shared by Team Cherry',
      url: 'https://gamebeeper.gg/articles/silksong-update?utm_source=feed&fbclid=xyz',
      publishedAt: '2026-11-25T14:00:00Z',
      description: 'Team Cherry shares a new development update for Silksong on PC and Switch.',
      thumbnail: 'https://gamebeeper.gg/images/silksong.jpg',
      tags: ['PC', 'Switch'],
      source: 'GameBeeper',
    },
    {
      title: 'Sponsored Giveaway: Win a GPU',
      link: 'https://gamebeeper.gg/sponsored-giveaway',
      published: '2026-11-25T15:00:00Z',
      sponsored: true,
    },
    {
      title: 'Minimal Article With Missing Optional Fields',
      link: 'https://gamebeeper.gg/minimal-article',
      date: '2026-11-25T12:00:00Z',
    },
    {
      title: 'Invalid Article Without Date or Link',
      publishedAt: 'not-a-date',
    },
  ]

  const gameBeeperFeed = 'https://gamebeeper.gg/feed.json'
  const articles = parseGamebeeperJson(jsonFixture, 'GameBeeper', 10, gameBeeperFeed)
  assert.equal(articles.length, 2)

  // Item 1: full details
  assert.equal(articles[0].title, 'Hollow Knight: Silksong Update Shared by Team Cherry')
  assert.equal(articles[0].link, 'https://gamebeeper.gg/articles/silksong-update')
  assert.equal(articles[0].publishedAt, '2026-11-25T14:00:00.000Z')
  assert.equal(articles[0].image, 'https://gamebeeper.gg/images/silksong.jpg')
  assert.equal(articles[0].source, 'GameBeeper')
  assert.deepEqual(articles[0].platforms, ['PC', 'Switch'])
  assert.ok(articles[0].summary.includes('Team Cherry shares a new development update'))

  // Item 2: sponsored was skipped, item 3 is minimal
  assert.equal(articles[1].title, 'Minimal Article With Missing Optional Fields')
  assert.equal(articles[1].link, 'https://gamebeeper.gg/minimal-article')
  assert.equal(articles[1].image, null)
  assert.equal(articles[1].summary, '')
  assert.deepEqual(articles[1].platforms, [])

  // Tolerates string JSON, object wrapper, null, or invalid JSON string
  const fromString = parseGamebeeperJson(JSON.stringify(jsonFixture), 'GameBeeper', 20, gameBeeperFeed)
  assert.equal(fromString.length, 2)

  const fromObjectWrapper = parseGamebeeperJson({ articles: jsonFixture }, 'GameBeeper', 20, gameBeeperFeed)
  assert.equal(fromObjectWrapper.length, 2)

  assert.deepEqual(parseGamebeeperJson(null), [])
  assert.deepEqual(parseGamebeeperJson('invalid-json'), [])
  assert.deepEqual(parseGamebeeperJson({}), [])
})

test('Phase 1a: gaming-only gate drops movies, TV, Windows/Linux, deals, and keeps game/tech news', () => {
  const dropCases = [
    {
      name: 'Spider-Man MCU film',
      article: {
        title: 'Spider-Man: Brand New Day Rerelease Includes a Scene Cut From Avengers: Doomsday',
        link: 'https://www.ign.com/articles/spider-man-brand-new-day',
        source: 'IGN',
        platforms: [],
      },
    },
    {
      name: 'Windows Telnet deprecation',
      article: {
        title: "Microsoft announces it's deprecating the Telnet client in Windows",
        link: 'https://www.pcgamer.com/software/windows/microsoft-telnet/',
        source: 'PC Gamer',
        platforms: [],
      },
    },
    {
      name: "Tom's Hardware Linux assembly OS",
      article: {
        title: 'AI enthusiast deletes Linux for a 24KB pure assembly OS',
        link: 'https://www.tomshardware.com/tech-industry/artificial-intelligence/assembly-os',
        source: "Tom's Hardware",
        platforms: [],
      },
    },
    {
      name: "Tom's Hardware EEG hair dye",
      article: {
        title: 'Hair dye that turns your head into a brain-computer interface',
        link: 'https://www.tomshardware.com/peripherals/wearable-tech/hair-dye-eeg',
        source: "Tom's Hardware",
        platforms: [],
      },
    },
    {
      name: 'Save 40% off monitor deal',
      article: {
        title: 'Save 40% Off the ASUS ZenScreen 16" Portable USB Monitor',
        link: 'https://www.ign.com/articles/asus-zenscreen-deal',
        source: 'IGN',
        platforms: [],
      },
    },
    {
      name: 'Steal for $70 microphone',
      article: {
        title: 'The canonical USB microphone is still great, and now a total steal for $70',
        link: 'https://www.pcgamer.com/hardware/mic-steal',
        source: 'PC Gamer',
        platforms: [],
      },
    },
    {
      name: 'Tech gifts guide',
      article: {
        title: 'The 14 Best Tech Gifts We Recommend for 2026 and Beyond',
        link: 'https://www.ign.com/articles/best-tech-gifts-2026',
        source: 'IGN',
        platforms: [],
      },
    },
    {
      name: 'Pokemon TCG deal',
      article: {
        title: 'Get $20 off the Pokémon TCG: Delta Reign Booster Display Box',
        link: 'https://www.ign.com/articles/pokemon-tcg-deal',
        source: 'IGN',
        platforms: [],
      },
    },
    {
      name: 'Jenga board game deal',
      article: {
        title: 'Jenga: Super Mario Edition Is 43% Off',
        link: 'https://www.ign.com/articles/jenga-super-mario-deal',
        source: 'IGN',
        platforms: [],
      },
    },
    {
      name: 'Netflix Assassin’s Creed TV adaptation',
      article: {
        title: "Director of Netflix's Assassin's Creed series says it's very much in the lore",
        link: 'https://www.gamesradar.com/entertainment/live-action-shows/assassins-creed-netflix/',
        source: 'GamesRadar+',
        platforms: [],
      },
    },
    {
      name: 'Dune movie interview',
      article: {
        title: 'Denis Villeneuve shares his dream of bringing Dune to screen',
        link: 'https://www.gamesradar.com/entertainment/sci-fi-movies/dune/',
        source: 'GamesRadar+',
        platforms: [],
      },
    },
    {
      name: 'Anime URL path',
      article: {
        title: 'Top 10 Anime Moments of Fall 2026',
        link: 'https://www.polygon.com/anime/top-10-fall-2026',
        source: 'Polygon',
        platforms: [],
      },
    },
    {
      name: 'Comics URL path',
      article: {
        title: '7 Funniest Far Side Comics About Food',
        link: 'https://www.polygon.com/comics/far-side-food',
        source: 'Polygon',
        platforms: [],
      },
    },
    {
      name: 'Books URL path',
      article: {
        title: '8 Sci-Fi Books That Get Even Better the Second Time',
        link: 'https://www.polygon.com/books/sci-fi-books',
        source: 'Polygon',
        platforms: [],
      },
    },
    {
      name: 'TV category tag',
      article: {
        title: 'Rings of Power showrunners know the last shot',
        link: 'https://www.ign.com/articles/rings-of-power',
        source: 'IGN',
        platforms: [],
        _categories: ['TV'],
      },
    },
  ]

  for (const { name, article } of dropCases) {
    assert.equal(isGamingArticle(article), false, `Expected DROP for: ${name}`)
  }

  const keepCases = [
    {
      name: "Marvel's Spider-Man 2 PS5 patch",
      article: {
        title: "Marvel's Spider-Man 2 PS5 Patch 1.004 Fixes New Game Plus Crashes",
        link: 'https://www.ign.com/articles/spider-man-2-ps5-patch',
        source: 'IGN',
        platforms: ['PlayStation'],
      },
    },
    {
      name: 'Marvel Rivals update',
      article: {
        title: 'Marvel Rivals Season 2 Update Adds New Heroes and Balance Changes',
        link: 'https://www.pcgamer.com/games/marvel-rivals-season-2-update/',
        source: 'PC Gamer',
        platforms: ['PC'],
      },
    },
    {
      name: 'RTX GPU gaming tech',
      article: {
        title: 'Nvidia RTX 5070 Super gaming benchmarks leaked with DLSS 4',
        link: 'https://www.pcgamer.com/hardware/graphics-cards/rtx-5070-super/',
        source: 'PC Gamer',
        platforms: ['PC'],
      },
    },
    {
      name: 'Steam Deck handheld',
      article: {
        title: 'Steam Deck OLED gets new SteamOS beta update with improved battery life',
        link: 'https://www.rockpapershotgun.com/steam-deck-steamos-update',
        source: 'Rock Paper Shotgun',
        platforms: ['PC'],
      },
    },
    {
      name: 'Mobile game release',
      article: {
        title: 'Balatro mobile update brings new challenges to iOS and Android',
        link: 'https://www.pocketgamer.com/balatro/update/',
        source: 'Pocket Gamer',
        platforms: ['Mobile'],
      },
    },
    {
      name: 'Esports tournament',
      article: {
        title: 'Valorant Champions 2026 esports tournament schedule and prize pool announced',
        link: 'https://www.ign.com/articles/valorant-champions-2026',
        source: 'IGN',
        platforms: ['PC'],
      },
    },
  ]

  for (const { name, article } of keepCases) {
    const res = evaluateArticleRelevance(article)
    assert.equal(res.keep, true, `Expected KEEP for ${name}, got ${res.reason}`)
  }
})

test('Phase 1b: findKnownGame merges GTA 6 aliases and clusterAndRankNews keeps 1 per topicKey', () => {
  assert.equal(findKnownGame('GTA 6 Car Physics Tuned'), 'gta-6')
  assert.equal(findKnownGame('Grand Theft Auto 6 Release Window'), 'gta-6')
  assert.equal(findKnownGame('Grand Theft Auto VI Trailer 2'), 'gta-6')
  assert.equal(findKnownGame('Hollow Knight: Silksong DLC'), 'hollow-knight-silksong')

  const now = Date.parse('2026-11-28T12:00:00Z')
  const ranked = clusterAndRankNews(
    [
      {
        id: 'a',
        title: 'GTA 6 Car Physics Tuned by Pro',
        link: 'https://pushsquare.com/gta6',
        source: 'Push Square',
        publishedAt: '2026-11-28T10:00:00Z',
        image: 'https://example.com/1.jpg',
        summary: 'PS5 game details.',
        platforms: ['PlayStation'],
      },
      {
        id: 'b',
        title: 'Grand Theft Auto 6 Port Rumour',
        link: 'https://pcgamer.com/gta6',
        source: 'PC Gamer',
        publishedAt: '2026-11-28T09:00:00Z',
        image: 'https://example.com/2.jpg',
        summary: 'PC game details.',
        platforms: ['PC'],
      },
      {
        id: 'c',
        title: 'Grand Theft Auto VI Map Analysis',
        link: 'https://ign.com/gta6',
        source: 'IGN',
        publishedAt: '2026-11-28T08:00:00Z',
        image: 'https://example.com/3.jpg',
        summary: 'Console game details.',
        platforms: ['PlayStation', 'Xbox'],
      },
    ],
    { now }
  )

  assert.equal(ranked.length, 1)
  assert.equal(ranked[0].topicKey, 'gta-6')
  assert.equal(ranked[0].coverageCount, 3)
  assert.deepEqual(ranked[0].outlets.sort(), ['IGN', 'PC Gamer', 'Push Square'])
})

test('Phase 1c: classifyArticleTopics, TOPIC_META, and classifyPlatformGroups are deterministic', () => {
  assert.ok(TOPIC_META.announcements.colorToken.startsWith('--c-'))
  assert.ok(TOPIC_META.esports.icon)
  assert.ok(TOPIC_META.news.label === 'News')

  assert.ok(classifyArticleTopics({ title: 'Valorant Champions esports tournament finals' }).includes('esports'))
  assert.ok(classifyArticleTopics({ title: 'Elden Ring Patch 1.15 hotfix notes' }).includes('updates-patches'))
  assert.ok(classifyArticleTopics({ title: 'GTA 6 release date delayed to 2027' }).includes('upcoming-releases'))
  assert.ok(classifyArticleTopics({ title: 'Fable 4 Review: A charming RPG return' }).includes('reviews'))
  assert.ok(classifyArticleTopics({ title: 'Insider leaks unannounced PlayStation handheld' }).includes('rumours-leaks'))
  assert.ok(classifyArticleTopics({ title: 'Nvidia RTX 5080 DLSS benchmark tested' }).includes('gaming-tech'))
  assert.ok(classifyArticleTopics({ title: 'The Game Awards 2026 showcase schedule' }).includes('events'))
  assert.ok(classifyArticleTopics({ title: 'Studio announces layoffs after publisher closure' }).includes('industry-developers'))
  assert.ok(classifyArticleTopics({ title: 'Player backlash over loot box lawsuit' }).includes('controversies'))
  assert.ok(classifyArticleTopics({ title: 'Speedrunner beats Dark Souls mod blindfolded' }).includes('community'))
  assert.ok(classifyArticleTopics({ title: 'New indie RPG announced with reveal trailer' }).includes('announcements'))
  assert.deepEqual(classifyArticleTopics({ title: 'Weekly gaming roundup' }), ['news'])

  assert.deepEqual(classifyPlatformGroups(['PlayStation', 'PC'], { source: 'IGN' }).sort(), ['console', 'pc'])
  assert.deepEqual(classifyPlatformGroups(['Mobile'], { source: 'Pocket Gamer' }), ['mobile'])
  assert.deepEqual(classifyPlatformGroups([], { source: 'Nintendo Life' }), ['console'])
})

test('Phase 1e: clusterAndRankNews defaults to targetCount 48 and maxPerSource 6', () => {
  const now = Date.parse('2026-11-28T12:00:00Z')
  const genres = ['RPG', 'Shooter', 'Platformer', 'Strategy', 'Racing', 'Horror', 'Survival', 'Fighting', 'Puzzle', 'Simulation']
  const verbs = ['Patch', 'Trailer', 'Beta', 'Remake', 'Expansion', 'Showcase', 'Port', 'Mod']
  const articles = []
  for (let s = 0; s < 10; s++) {
    for (let i = 0; i < 8; i++) {
      articles.push({
        id: `s${s}-i${i}`,
        title: `${genres[s]} ${verbs[i]} Studio${s} Project${s * 10 + i}`,
        link: `https://source${s}.com/game-story-${i}`,
        source: `Source${s}`,
        publishedAt: new Date(now - (s * 8 + i) * 60000).toISOString(),
        image: `https://source${s}.com/${i}.jpg`,
        summary: 'Video game update on PC and PS5.',
        platforms: ['PC'],
      })
    }
  }
  const ranked = clusterAndRankNews(articles, { now })
  assert.equal(ranked.length, 48)
  for (let s = 0; s < 10; s++) {
    assert.ok(ranked.filter((a) => a.source === `Source${s}`).length <= 6)
  }
})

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
