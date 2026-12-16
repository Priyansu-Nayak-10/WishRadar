import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'
import {
  mapSearchResultToCardProps,
  computeSearchFilterCounts,
  sliceSearchResults,
  SEARCH_INITIAL_COUNT,
  SEARCH_LOAD_BATCH,
} from '../gameCardMapper.js'

describe('Search experience (HeaderSearch, Full-Bleed GameCard, batching)', () => {
  let viteServer

  before(async () => {
    viteServer = await createServer({
      server: { middlewareMode: true },
      appType: 'custom',
      logLevel: 'silent',
    })
  })

  after(async () => {
    if (viteServer) await viteServer.close()
  })

  it('HeaderSearch renders combobox input and keeps listbox closed initially', async () => {
    const { default: HeaderSearch } = await viteServer.ssrLoadModule('/src/components/HeaderSearch.jsx')
    const html = renderToString(React.createElement(HeaderSearch, { submittedQuery: 'GTA' }))
    assert.ok(!html.includes('<select'))
    assert.ok(!html.includes('role="listbox"'))
    assert.ok(html.includes('role="combobox"'))
    assert.ok(html.includes('aria-expanded="false"'))
    assert.ok(html.includes('Clear search'))
  })

  it('GameCard renders FullBleedCard for all 4 price states, missing art fallback, and skeleton parity', async () => {
    const { default: GameCard } = await viteServer.ssrLoadModule('/src/components/GameCard.jsx')

    // Skeleton
    const skelHtml = renderToString(React.createElement(GameCard, { loading: true }))
    assert.ok(skelHtml.includes('wr-fullbleed-card--skeleton'))
    assert.ok(skelHtml.includes('wr-game-card__skel-line--title'))
    assert.ok(skelHtml.includes('wr-game-card__skel-line--meta'))
    assert.ok(skelHtml.includes('wr-game-card__skel-price-block'))

    // 1. On sale + Bundle badge
    const saleProps = mapSearchResultToCardProps({
      itadId: '1',
      title: 'GTA V Enhanced & Great White Shark Card',
      editionLabel: 'Bundle',
      editionTone: 'bundle',
      steamAppId: '271590',
      bestPrice: { price: 1649, regular: 3749, cut: 56, store: 'Steam' },
    })
    const saleHtml = renderToString(React.createElement(GameCard, saleProps))
    assert.ok(saleHtml.includes('wr-fullbleed-card'))
    assert.ok(saleHtml.includes('library_600x900.jpg'))
    assert.ok(saleHtml.includes('wr-game-card__badge--bundle'))
    assert.ok(saleHtml.includes('-56%'))
    assert.ok(saleHtml.includes('Best price on Steam'))

    // 2. Full price + Edition badge
    const fullProps = mapSearchResultToCardProps({
      itadId: '2',
      title: 'GTA Trilogy Definitive Edition',
      editionLabel: 'Definitive',
      editionTone: 'edition',
      bestPrice: { price: 3999, regular: 3999, cut: 0, store: 'Epic' },
    })
    const fullHtml = renderToString(React.createElement(GameCard, fullProps))
    assert.ok(fullHtml.includes('wr-game-card__badge--edition'))
    assert.ok(fullHtml.includes('full price'))
    assert.ok(fullHtml.includes('wr-fullbleed-card__fallback')) // Missing image -> initials

    // 3. No active deal + historyLow
    const noDealProps = mapSearchResultToCardProps({
      itadId: '3',
      title: 'Grand Theft Auto V',
      historyLow: 952,
    })
    const noDealHtml = renderToString(React.createElement(GameCard, noDealProps))
    assert.ok(noDealHtml.includes('No active deal'))
    assert.ok(noDealHtml.includes('Lowest ever'))

    // 4. Unreleased
    const unreleasedProps = mapSearchResultToCardProps({
      itadId: '4',
      title: 'Grand Theft Auto VI',
      tba: true,
    })
    const unreleasedHtml = renderToString(React.createElement(GameCard, unreleasedProps))
    assert.ok(unreleasedHtml.includes('Unreleased'))
    assert.ok(unreleasedHtml.includes('Wishlist to get notified'))
  })

  it('computes filter counts and slices search results 20 initially then +10', () => {
    const items = Array.from({ length: 35 }, (_, i) => ({
      itadId: `id-${i}`,
      title: `Game ${i}`,
      type: i % 5 === 0 ? 'bundle' : 'game',
      editionTone: i % 5 === 0 ? 'bundle' : i % 3 === 0 ? 'edition' : 'base',
      bestPrice: i % 2 === 0 ? { price: 499, cut: 50 } : null,
    }))
    const counts = computeSearchFilterCounts(items)
    assert.equal(counts.all, 35)
    assert.equal(counts.bundles, 7)
    assert.equal(counts.sale, 18)

    const firstBatch = sliceSearchResults(items, SEARCH_INITIAL_COUNT)
    assert.equal(firstBatch.visibleItems.length, 20)
    assert.equal(firstBatch.hasMore, true)

    const secondBatch = sliceSearchResults(items, SEARCH_INITIAL_COUNT + SEARCH_LOAD_BATCH)
    assert.equal(secondBatch.visibleItems.length, 30)
    assert.equal(secondBatch.hasMore, true)

    const finalBatch = sliceSearchResults(items, SEARCH_INITIAL_COUNT + SEARCH_LOAD_BATCH * 2)
    assert.equal(finalBatch.visibleItems.length, 35)
    assert.equal(finalBatch.hasMore, false)
  })
})
