import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  extractBaseTitle,
  classifyEditionOrType,
  buildStorePriceList,
  mapItadSearchResult,
} from '../itadSearch.js'
import { resolveGameOffer } from '../gameOffer.js'
import { enrichItadResultsWithRawg } from '../discoverApi.js'

describe('itadSearch helpers', () => {
  it('extractBaseTitle strips edition suffixes cleanly', () => {
    assert.equal(extractBaseTitle('Grand Theft Auto V Enhanced'), 'Grand Theft Auto V')
    assert.equal(extractBaseTitle('Hogwarts Legacy: Digital Deluxe Edition'), 'Hogwarts Legacy')
    assert.equal(extractBaseTitle('The Witcher 3: Wild Hunt - Complete Edition'), 'The Witcher 3: Wild Hunt')
    assert.equal(extractBaseTitle('Elden Ring'), 'Elden Ring')
  })

  it('classifyEditionOrType labels base games, editions, bundles, and DLCs', () => {
    assert.deepEqual(classifyEditionOrType({ title: 'Grand Theft Auto V', type: 'game' }), {
      normalizedType: 'game',
      badgeLabel: 'Base Game',
      badgeTone: 'base',
    })
    assert.deepEqual(classifyEditionOrType({ title: 'Grand Theft Auto V Enhanced', type: 'game' }), {
      normalizedType: 'game',
      badgeLabel: 'Enhanced',
      badgeTone: 'edition',
    })
    assert.deepEqual(
      classifyEditionOrType({ title: 'Grand Theft Auto V Enhanced & Great White Shark Card', type: 'game' }),
      {
        normalizedType: 'bundle',
        badgeLabel: 'Bundle',
        badgeTone: 'bundle',
      }
    )
    assert.deepEqual(
      classifyEditionOrType({ title: 'Grand Theft Auto: The Trilogy - The Definitive Edition', type: 'package' }),
      {
        normalizedType: 'bundle',
        badgeLabel: 'Bundle',
        badgeTone: 'bundle',
      }
    )
    assert.deepEqual(
      classifyEditionOrType({ title: 'ELDEN RING Shadow of the Erdtree', type: 'dlc' }),
      {
        normalizedType: 'dlc',
        badgeLabel: 'DLC',
        badgeTone: 'dlc',
      }
    )
  })

  it('buildStorePriceList sorts all stores by lowest price, marks best, and builds verified links', () => {
    const priceEntry = {
      id: '019548b5-653e-7101-ae11-8f0bfbd15ee6',
      historyLow: { all: { amount: 1027.51 } },
      deals: [
        {
          shop: { id: 61, name: 'Steam' },
          price: { amount: 2499, currency: 'INR' },
          regular: { amount: 2499, currency: 'INR' },
          cut: 0,
          url: 'https://itad.link/steam-gta',
        },
        {
          shop: { id: 48, name: 'Microsoft Store' },
          price: { amount: 1249.5, currency: 'INR' },
          regular: { amount: 2499, currency: 'INR' },
          cut: 50,
          url: 'https://itad.link/ms-gta',
        },
        {
          shop: { id: 52, name: 'EA Store' },
          price: { amount: 1500, currency: 'INR' },
          regular: { amount: 2500, currency: 'INR' },
          cut: 40,
          url: 'https://www.ea.com',
        },
      ],
    }

    const { stores, bestPrice, historyLow } = buildStorePriceList(priceEntry, {
      title: 'Grand Theft Auto V Enhanced',
      steamAppId: '3240220',
    })

    assert.equal(stores.length, 3)
    assert.equal(historyLow, 1027.51)

    // Best price is Microsoft Store
    assert.equal(bestPrice.store, 'Microsoft Store')
    assert.equal(bestPrice.isBest, true)
    assert.equal(bestPrice.price, 1249.5)
    assert.equal(bestPrice.cut, 50)
    assert.equal(bestPrice.url, 'https://itad.link/ms-gta')

    // EA Store uses verified EA catalog search URL
    const ea = stores.find((s) => s.store === 'EA Store')
    assert.ok(ea.url.includes('ea.com/games/library/pc-games?search='))

    // Steam uses direct Steam app URL when steamAppId is known
    const steam = stores.find((s) => s.store === 'Steam')
    assert.equal(steam.url, 'https://store.steampowered.com/app/3240220')
    assert.equal(steam.isBest, false)
  })

  it('mapItadSearchResult maps ITAD item, prices, and Steam AppID', () => {
    const mapped = mapItadSearchResult(
      {
        id: '019548b5-653e-7101-ae11-8f0bfbd15ee6',
        slug: 'grand-theft-auto-v-enhanced',
        title: 'Grand Theft Auto V Enhanced',
        type: 'game',
        assets: { banner600: 'https://assets.isthereanydeal.com/gta.jpg' },
      },
      {
        id: '019548b5-653e-7101-ae11-8f0bfbd15ee6',
        historyLow: { all: { amount: 1027.51 } },
        deals: [
          {
            shop: { id: 48, name: 'Microsoft Store' },
            price: { amount: 1249.5, currency: 'INR' },
            regular: { amount: 2499, currency: 'INR' },
            cut: 50,
            url: 'https://itad.link/ms-gta',
          },
        ],
      },
      'app/3240220'
    )

    assert.equal(mapped.itadId, '019548b5-653e-7101-ae11-8f0bfbd15ee6')
    assert.equal(mapped.editionLabel, 'Enhanced')
    assert.equal(mapped.steamAppId, '3240220')
    assert.equal(mapped.bestPrice.store, 'Microsoft Store')
    assert.equal(mapped.bestPrice.cut, 50)
    assert.equal(mapped.stores.length, 1)
  })

  it('resolveGameOffer names best store on Get deal CTA and handles 0% cut / no_deal', () => {
    const dealOffer = resolveGameOffer({
      title: 'Grand Theft Auto V Enhanced',
      stores: [
        { store: 'Microsoft Store', price: 1249.5, regular: 2499, cut: 50, url: 'https://itad.link/ms-gta', isBest: true },
        { store: 'Steam', price: 2499, regular: 2499, cut: 0, url: 'https://store.steampowered.com/app/3240220', isBest: false },
      ],
    })
    assert.equal(dealOffer.type, 'deal')
    assert.equal(dealOffer.ctaText, 'Get deal on Microsoft Store')
    assert.equal(dealOffer.ctaUrl, 'https://itad.link/ms-gta')

    const regularOffer = resolveGameOffer({
      title: 'Elden Ring',
      stores: [
        { store: 'Steam', price: 3599, regular: 3599, cut: 0, url: 'https://store.steampowered.com/app/1245620', isBest: true },
      ],
    })
    assert.equal(regularOffer.type, 'price')
    assert.equal(regularOffer.badge, null)
    assert.equal(regularOffer.ctaText, 'View on Steam')

    const noDealOffer = resolveGameOffer(
      { title: 'Grand Theft Auto V' },
      { livePrice: { status: 'no_deal', deal: null, stores: [], historyLow: 950 } }
    )
    assert.equal(noDealOffer.type, 'no_deal')
    assert.equal(noDealOffer.message, 'No active deals right now')
    assert.equal(noDealOffer.formattedHistoryLow, '₹950')
  })

  it('enrichItadResultsWithRawg returns ITAD results intact when RAWG is unavailable', async () => {
    const items = [{ id: '1', title: 'Grand Theft Auto V Enhanced', source: 'itad' }]
    const enriched = await enrichItadResultsWithRawg(items, 'Grand Theft Auto')
    assert.deepEqual(enriched, items)
  })
})
