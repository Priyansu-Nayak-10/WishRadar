import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  SEARCH_INITIAL_COUNT,
  SEARCH_LOAD_BATCH,
  mapSearchResultToCardProps,
  computeSearchFilterCounts,
  filterSearchResults,
  sortSearchResults,
  sliceSearchResults,
} from '../gameCardMapper.js'

const NOW_MS = Date.parse('2026-12-01T00:00:00.000Z')

describe('gameCardMapper', () => {
  it('maps all four price states accurately', () => {
    // 1. On sale
    const saleCard = mapSearchResultToCardProps(
      {
        itadId: '1',
        title: 'Grand Theft Auto V Enhanced',
        editionLabel: 'Enhanced',
        editionTone: 'edition',
        bestPrice: { price: 1249.5, regular: 2499, cut: 50, store: 'Microsoft Store' },
      },
      NOW_MS
    )
    assert.equal(saleCard.priceInfo.state, 'sale')
    assert.equal(saleCard.priceInfo.cut, 50)
    assert.equal(saleCard.priceInfo.store, 'Microsoft Store')
    assert.equal(saleCard.priceInfo.isApproximate, false)
    assert.deepEqual(saleCard.badge, { label: 'Enhanced', tone: 'edition' })

    const approxCard = mapSearchResultToCardProps(
      {
        itadId: '1b',
        title: 'Red Dead Redemption 2',
        bestPrice: { price: 1087.28, regular: 4999, cut: 78, store: 'GreenManGaming', storeId: 36, isApproximate: true },
      },
      NOW_MS
    )
    assert.equal(approxCard.priceInfo.isApproximate, true)
    assert.equal(approxCard.priceInfo.storeId, 36)

    // 2. Full price, no discount
    const fullCard = mapSearchResultToCardProps(
      {
        itadId: '2',
        title: 'Elden Ring',
        editionLabel: 'Base Game',
        editionTone: 'base',
        bestPrice: { price: 3599, regular: 3599, cut: 0, store: 'Steam' },
      },
      NOW_MS
    )
    assert.equal(fullCard.priceInfo.state, 'full')
    assert.equal(fullCard.priceInfo.price, 3599)
    assert.equal(fullCard.priceInfo.store, 'Steam')
    assert.equal(fullCard.badge, null)

    // 3. No active deal (with and without historyLow)
    const noDealWithLow = mapSearchResultToCardProps(
      {
        itadId: '3',
        title: 'Grand Theft Auto V',
        editionLabel: 'Base Game',
        editionTone: 'base',
        bestPrice: null,
        historyLow: 950,
      },
      NOW_MS
    )
    assert.equal(noDealWithLow.priceInfo.state, 'no_deal')
    assert.equal(noDealWithLow.priceInfo.historyLow, 950)

    const noDealNoLow = mapSearchResultToCardProps(
      {
        itadId: '4',
        title: 'Episodes from Liberty City',
        bestPrice: null,
      },
      NOW_MS
    )
    assert.equal(noDealNoLow.priceInfo.state, 'no_deal')
    assert.equal(noDealNoLow.priceInfo.historyLow, null)

    // 4. Unreleased
    const unreleasedCard = mapSearchResultToCardProps(
      {
        itadId: '5',
        title: 'Grand Theft Auto VI',
        released: '2027-05-01',
        bestPrice: null,
      },
      NOW_MS
    )
    assert.equal(unreleasedCard.priceInfo.state, 'unreleased')
  })

  it('preserves steamAppId and null image for missing art fallback', () => {
    const card = mapSearchResultToCardProps(
      {
        itadId: '6',
        title: 'GameBillet Bundle',
        editionLabel: 'Bundle',
        editionTone: 'bundle',
        image: null,
        steamAppId: '3240220',
        bestPrice: null,
      },
      NOW_MS
    )
    assert.equal(card.image, null)
    assert.equal(card.steamAppId, '3240220')
    assert.deepEqual(card.badge, { label: 'Bundle', tone: 'bundle' })
  })

  it('computes filter chip counts and filters accurately', () => {
    const sample = [
      { id: '1', type: 'game', editionTone: 'base', bestPrice: { price: 500, cut: 50 } },
      { id: '2', type: 'game', editionTone: 'edition', bestPrice: { price: 1249, cut: 50 } },
      { id: '3', type: 'package', editionTone: 'bundle', bestPrice: { price: 1088, cut: 67 } },
      { id: '4', type: 'game', editionTone: 'base', bestPrice: { price: 3599, cut: 0 } },
      { id: '5', type: 'dlc', editionTone: 'dlc', bestPrice: null },
    ]

    const counts = computeSearchFilterCounts(sample)
    assert.deepEqual(counts, {
      all: 5,
      games: 2,
      editions: 1,
      bundles: 1,
      sale: 3,
    })

    assert.equal(filterSearchResults(sample, 'sale').length, 3)
    assert.equal(filterSearchResults(sample, 'editions').length, 1)
    assert.equal(filterSearchResults(sample, 'bundles').length, 1)
    assert.equal(filterSearchResults(sample, 'games').length, 2)
  })

  it('sorts on-sale first, then full price, then no_deal, then unreleased last', () => {
    const items = [
      { title: 'Grand Theft Auto VI', released: '2027-01-01', bestPrice: null },
      { title: 'Legacy GTA V', bestPrice: null },
      { title: 'Elden Ring', bestPrice: { price: 3599, cut: 0 } },
      { title: 'GTA V Enhanced', bestPrice: { price: 1249, cut: 50 } },
    ]

    const sorted = sortSearchResults(items, 'sale_first', NOW_MS)
    assert.deepEqual(
      sorted.map((x) => x.title),
      ['GTA V Enhanced', 'Elden Ring', 'Legacy GTA V', 'Grand Theft Auto VI']
    )
  })

  it('slices initial 20 results and supports progressive +10 batches', () => {
    assert.equal(SEARCH_INITIAL_COUNT, 20)
    assert.equal(SEARCH_LOAD_BATCH, 10)
    const items = Array.from({ length: 25 }, (_, i) => ({ id: i + 1 }))

    const initial = sliceSearchResults(items, SEARCH_INITIAL_COUNT)
    assert.equal(initial.visibleItems.length, 20)
    assert.equal(initial.hasMore, true)

    const nextBatch = sliceSearchResults(items, SEARCH_INITIAL_COUNT + SEARCH_LOAD_BATCH)
    assert.equal(nextBatch.visibleItems.length, 25)
    assert.equal(nextBatch.hasMore, false)

    const small = sliceSearchResults(items.slice(0, 12), SEARCH_INITIAL_COUNT)
    assert.equal(small.visibleItems.length, 12)
    assert.equal(small.hasMore, false)
  })
})
