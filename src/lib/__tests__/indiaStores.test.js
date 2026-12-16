import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  APPROXIMATE_PRICE_NOTE,
  formatIndiaStorePrice,
  getIndiaStoreMeta,
} from '../indiaStores.js'
import { buildStorePriceList } from '../itadSearch.js'
import { resolveGameOffer } from '../gameOffer.js'
import { bestDeal } from '../../../scripts/lib/itad.mjs'

describe('India store allowlist & tier rules', () => {
  it('classifies Tier 1, Tier 2, Tier 3, one-Gamesplanet, and hidden stores', () => {
    // Tier 1 (exact INR)
    for (const [id, name] of [
      [61, 'Steam'],
      [16, 'Epic Game Store'],
      [48, 'Microsoft Store'],
      [52, 'EA Store'],
    ]) {
      assert.deepEqual(getIndiaStoreMeta(id, name), {
        tier: 1,
        allowlisted: true,
        bestEligible: true,
        isApproximate: false,
      })
    }

    // Tier 2 (converted INR, eligible for best price)
    for (const [id, name] of [
      [35, 'GOG'],
      [37, 'Humble Store'],
      [6, 'Fanatical'],
      [36, 'GreenManGaming'],
    ]) {
      assert.deepEqual(getIndiaStoreMeta(id, name), {
        tier: 2,
        allowlisted: true,
        bestEligible: true,
        isApproximate: true,
      })
    }

    // Tier 3 (comparison list only; never best price)
    for (const [id, name] of [
      [29, 'GamesPlanet US'],
      [null, 'DLGamer'],
      [999, 'DLGamer'],
      [24, 'GamersGate'],
      [64, 'WinGameStore'],
      [42, 'IndieGala Store'],
    ]) {
      assert.deepEqual(getIndiaStoreMeta(id, name), {
        tier: 3,
        allowlisted: true,
        bestEligible: false,
        isApproximate: true,
      })
    }

    // Excluded regional GamesPlanet variants & un-allowlisted stores
    for (const [id, name] of [
      [26, 'GamesPlanet UK'],
      [27, 'GamesPlanet DE'],
      [28, 'GamesPlanet FR'],
      [50, 'Nuuvem'],
      [20, 'GameBillet'],
      [78, 'Zapagames'],
      [2, 'AllYouPlay'],
      [999, 'MacGameStore'],
      [998, 'Ubisoft Store'],
    ]) {
      assert.equal(getIndiaStoreMeta(id, name).allowlisted, false, `${name} (${id}) should be hidden`)
    }
  })

  it('filters out non-allowlisted stores, keeps only GamesPlanet US, and never gives BEST PRICE to Tier 3', () => {
    const priceEntry = {
      id: 'itad-re4',
      historyLow: { all: { amount: 249 } },
      deals: [
        { shop: { id: 78, name: 'Zapagames' }, price: { amount: 180, currency: 'INR' }, regular: { amount: 999 }, cut: 82, url: 'https://zapa.example' },
        { shop: { id: 24, name: 'GamersGate' }, price: { amount: 210, currency: 'INR' }, regular: { amount: 999 }, cut: 79, url: 'https://gg.example' },
        { shop: { id: 29, name: 'GamesPlanet US' }, price: { amount: 260, currency: 'INR' }, regular: { amount: 999 }, cut: 74, url: 'https://gp-us.example' },
        { shop: { id: 26, name: 'GamesPlanet UK' }, price: { amount: 255, currency: 'INR' }, regular: { amount: 999 }, cut: 74, url: 'https://gp-uk.example' },
        { shop: { id: 6, name: 'Fanatical' }, price: { amount: 299.5, currency: 'INR' }, regular: { amount: 999 }, cut: 70, url: 'https://fan.example' },
        { shop: { id: 61, name: 'Steam' }, price: { amount: 499, currency: 'INR' }, regular: { amount: 1999 }, cut: 75, url: 'https://store.steampowered.com/app/254700' },
      ],
    }

    const { stores, bestPrice } = buildStorePriceList(priceEntry, { title: 'Resident Evil 4 (2005)' })

    // Zapagames and GamesPlanet UK must be excluded; GamersGate, GamesPlanet US, Fanatical, Steam remain
    assert.deepEqual(
      stores.map((s) => s.store),
      ['GamersGate', 'GamesPlanet US', 'Fanatical', 'Steam']
    )

    // Tier 3 (GamersGate, GamesPlanet US) are cheapest in comparison list, yet Fanatical (Tier 2) gets BEST PRICE
    assert.equal(bestPrice?.store, 'Fanatical')
    assert.equal(bestPrice?.isBest, true)
    assert.equal(bestPrice?.isApproximate, true)
    assert.equal(bestPrice?.formattedPrice, '≈₹299.50')
    assert.equal(bestPrice?.formattedRegular, null)

    const gg = stores.find((s) => s.store === 'GamersGate')
    assert.equal(gg.isBest, false)
    assert.equal(gg.isApproximate, true)
    assert.equal(gg.formattedPrice, '≈₹210')
    assert.equal(gg.formattedRegular, null)

    const steam = stores.find((s) => s.store === 'Steam')
    assert.equal(steam.isBest, false)
    assert.equal(steam.isApproximate, false)
    assert.equal(steam.formattedPrice, '₹499')
    assert.equal(steam.formattedRegular, '₹1,999')
  })

  it('returns empty stores and null bestPrice when all shops are excluded', () => {
    const priceEntry = {
      id: 'itad-only-excluded',
      deals: [
        { shop: { id: 50, name: 'Nuuvem' }, price: { amount: 300, currency: 'INR' }, regular: { amount: 600 }, cut: 50 },
        { shop: { id: 27, name: 'GamesPlanet DE' }, price: { amount: 350, currency: 'INR' }, regular: { amount: 700 }, cut: 50 },
      ],
    }
    const { stores, bestPrice } = buildStorePriceList(priceEntry, { title: 'Hidden Only' })
    assert.deepEqual(stores, [])
    assert.equal(bestPrice, null)
  })

  it('bestDeal selects cheapest from Tier 1 + Tier 2 and excludes Tier 3 & unlisted', () => {
    const entry = {
      id: 'itad-1',
      deals: [
        { shop: { id: 24, name: 'GamersGate' }, price: { amount: 150, currency: 'INR' }, regular: { amount: 500 }, cut: 70, url: 'https://gg.example' },
        { shop: { id: 35, name: 'GOG' }, price: { amount: 220, currency: 'INR' }, regular: { amount: 800 }, cut: 72, url: 'https://gog.example' },
        { shop: { id: 61, name: 'Steam' }, price: { amount: 250, currency: 'INR' }, regular: { amount: 999 }, cut: 75, url: 'https://steam.example' },
      ],
    }
    const deal = bestDeal(entry)
    assert.equal(deal?.store, 'GOG')
    assert.equal(deal?.isApproximate, true)
    assert.equal(deal?.tier, 2)
  })

  it('resolveGameOffer formats Tier 2 best price with ≈ and hides discount/strikethrough, and never promotes Tier 3', () => {
    const { stores: tier2Stores } = buildStorePriceList({
      id: 'itad-2',
      deals: [
        { shop: { id: 36, name: 'GreenManGaming' }, price: { amount: 449.25, currency: 'INR' }, regular: { amount: 1499 }, cut: 70, url: 'https://gmg.example' },
        { shop: { id: 61, name: 'Steam' }, price: { amount: 699, currency: 'INR' }, regular: { amount: 1499 }, cut: 53, url: 'https://steam.example' },
      ],
    })
    const offer2 = resolveGameOffer({ title: 'Test Game' }, { livePrice: { stores: tier2Stores } })
    assert.equal(offer2.store, 'GreenManGaming')
    assert.equal(offer2.formattedPrice, '≈₹449.25')
    assert.equal(offer2.formattedRegular, null)
    assert.equal(offer2.discount, 0)
    assert.equal(offer2.isApproximate, true)

    const { stores: tier3Only } = buildStorePriceList({
      id: 'itad-3',
      deals: [
        { shop: { id: 64, name: 'WinGameStore' }, price: { amount: 300, currency: 'INR' }, regular: { amount: 999 }, cut: 70, url: 'https://wgs.example' },
      ],
    })
    const offer3 = resolveGameOffer({ title: 'Tier 3 Only' }, { livePrice: { status: 'no_deal', stores: tier3Only } })
    assert.equal(offer3.type, 'no_deal')
    assert.equal(offer3.stores.length, 1)
    assert.equal(offer3.stores[0].store, 'WinGameStore')
    assert.equal(formatIndiaStorePrice('₹100', true), '≈₹100')
    assert.equal(APPROXIMATE_PRICE_NOTE, 'Converted from USD/EUR. Final price may vary.')
  })
})
