import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'
import {
  compactSearchText,
  getSearchMatchRank,
  matchesSearchText,
  normalizeSearchText,
} from '../searchNormalize.js'
import { mergeAndRankLiveResults, searchLocalCatalog } from '../liveSearch.js'
import { fetchGamePriceHistory } from '../priceHistory.js'
import { createItadSearchHandler } from '../../../api/itad-search.js'

test('normalizeSearchText and compactSearchText handle accents, apostrophes, hyphens, and short inputs', () => {
  assert.equal(normalizeSearchText("Marvel's Spider-Man 2"), 'marvels spider man 2')
  assert.equal(compactSearchText("Marvel's Spider-Man 2"), 'marvelsspiderman2')
  assert.equal(normalizeSearchText('Pokémon: Legends'), 'pokemon legends')
  assert.equal(normalizeSearchText("Assassin's Creed®"), 'assassins creed')
  assert.equal(normalizeSearchText(''), '')
  assert.equal(normalizeSearchText('a'), 'a')
})

test('matchesSearchText matches spiderman, spider man, spider-man, Spider Man 2, marvels spider, witcher, assassins creed', () => {
  const spiderTitle = "Marvel's Spider-Man Remastered"
  for (const q of ['spiderman', 'spider man', 'spider-man', 'marvels spider']) {
    assert.equal(matchesSearchText(spiderTitle, q), true, `Expected "${q}" to match "${spiderTitle}"`)
  }
  assert.equal(matchesSearchText("Marvel's Spider-Man 2", 'Spider Man 2'), true)
  assert.equal(matchesSearchText('The Witcher 3: Wild Hunt', 'witcher'), true)
  assert.equal(matchesSearchText("Assassin's Creed Valhalla", 'assassins creed'), true)
  assert.equal(matchesSearchText("Marvel's Spider-Man", ''), false)
})

test('getSearchMatchRank orders exact > startsWith > wordStartsWith > contains', () => {
  const titles = [
    'The Witcher 3: Wild Hunt',
    'Witcher',
    'Witcher Tales: Thronebreaker',
    'Super WitcherMod',
  ]
  const sorted = [...titles].sort(
    (a, b) => getSearchMatchRank(a, 'witcher') - getSearchMatchRank(b, 'witcher')
  )
  assert.deepEqual(sorted, [
    'Witcher',
    'Witcher Tales: Thronebreaker',
    'The Witcher 3: Wild Hunt',
    'Super WitcherMod',
  ])
})

test('searchLocalCatalog and mergeAndRankLiveResults dedupe and rank local + upstream results', () => {
  const local = searchLocalCatalog('spiderman', {
    deals: [
      { itadId: 'id-1', title: "Marvel's Spider-Man Remastered", price: 1999, cut: 50, shop: { name: 'Steam' } },
    ],
    wishlist: [{ title: "Marvel's Spider-Man 2", platform: 'PC' }],
  })
  assert.equal(local.length, 2)

  const merged = mergeAndRankLiveResults(
    local,
    [
      { itadId: 'id-1', title: "Marvel's Spider-Man Remastered", priceInfo: { state: 'sale', price: 1999, cut: 50 } },
      { itadId: 'id-3', title: "Marvel's Spider-Man: Miles Morales", priceInfo: { state: 'no_deal' } },
    ],
    'spiderman',
    8
  )
  assert.equal(merged.length, 3)
})

test('api/itad-search falls back to compact prefix query so spiderman finds Marvels Spider-Man', async () => {
  const calls = []
  const handler = createItadSearchHandler({
    getApiKey: () => 'test-key',
    createClientImpl: () => ({
      searchGames: async (q) => {
        calls.push(q)
        if (q === 'spiderman') return []
        if (q === 'spide') {
          return [
            { id: '018d-spidey', title: "Marvel's Spider-Man Remastered", slug: 'spider-man' },
            { id: '018d-other', title: 'Spidersaurs', slug: 'spidersaurs' },
          ]
        }
        return []
      },
      lookupShopGameIds: async () => ({}),
      getRequestsUsed: () => calls.length,
    }),
    fetchPricesImpl: async () => [],
  })

  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v },
    status(c) { this.statusCode = c; return this },
    json(b) { this.body = b; return this },
  }

  await handler({ method: 'GET', headers: { 'x-forwarded-for': '10.2.0.1' }, query: { q: 'spiderman' } }, res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'public, s-maxage=300, stale-while-revalidate=600')
  assert.deepEqual(calls, ['spiderman', 'spide'])
  assert.equal(res.body.results.length, 1)
  assert.equal(res.body.results[0].title, "Marvel's Spider-Man Remastered")
})

test('fetchGamePriceHistory treats only API JSON 404 no_history as empty; HTML/non-JSON/missing-route 404s reject', async () => {
  const origFetch = globalThis.fetch
  try {
    // 1. API JSON 404 no_history -> neutral empty
    globalThis.fetch = async () => ({
      ok: false,
      status: 404,
      headers: { get: () => 'application/json' },
      json: async () => ({ status: 'no_history', points: [] }),
    })
    const okEmpty = await fetchGamePriceHistory('018d937f-6136-71e4-a7d4-088a2e8f58ad')
    assert.equal(okEmpty.status, 'no_history')
    assert.deepEqual(okEmpty.points, [])

    // 2. HTML/SPA fallback 404 -> throws for red error + Retry
    globalThis.fetch = async () => ({
      ok: false,
      status: 404,
      headers: { get: () => 'text/html; charset=utf-8' },
      json: async () => { throw new Error('not json') },
    })
    await assert.rejects(
      () => fetchGamePriceHistory('018d937f-6136-71e4-a7d4-088a2e8f58ad'),
      /404/
    )

    // 3. Missing route JSON 404 without no_history/points shape -> throws
    globalThis.fetch = async () => ({
      ok: false,
      status: 404,
      headers: { get: () => 'application/json' },
      json: async () => ({ error: 'Not found' }),
    })
    await assert.rejects(
      () => fetchGamePriceHistory('018d937f-6136-71e4-a7d4-088a2e8f58ad'),
      /404/
    )
  } finally {
    globalThis.fetch = origFetch
  }

  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { default: PriceHistorySection } = await vite.ssrLoadModule('/src/components/PriceHistorySection.jsx')
    const emptyHtml = renderToString(
      React.createElement(PriceHistorySection, { loading: false, error: null, history: { points: [], historyLow: null } })
    )
    assert.ok(emptyHtml.includes('No price history available yet.'))
    assert.equal(emptyHtml.includes('Retry'), false)

    const errHtml = renderToString(
      React.createElement(PriceHistorySection, {
        loading: false,
        error: "Couldn't load price history right now.",
        onRetry: () => {},
      })
    )
    assert.ok(errHtml.includes('Price history unavailable right now'))
    assert.ok(errHtml.includes('role="status"'))
    assert.ok(errHtml.includes('Retry'))
    assert.equal(errHtml.includes('gdm-notice--error'), false)

    const loadedHtml = renderToString(
      React.createElement(PriceHistorySection, {
        loading: false,
        error: null,
        currentPrice: 399,
        history: {
          points: [
            { date: '2026-01-01', price: 999 },
            { date: '2026-06-01', price: 399 },
          ],
          historyLow: { price: 299, store: 'Steam' },
        },
      })
    )
    assert.ok(loadedHtml.includes('<svg'))
    assert.equal(loadedHtml.includes('Price history unavailable right now'), false)
  } finally {
    await vite.close()
  }
})
