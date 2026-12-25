import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  isAddonOrDlcTitle,
  isEditionQuery,
  shouldExcludeSearchCandidate,
  normalizeTitleAndEdition,
} from '../titleMatch.js'
import { strictMatchScore, resolveItadId } from '../../../scripts/lib/itad.mjs'
import { matchDealForGame } from '../dealsData.js'
import { createItadSearchHandler } from '../../../api/itad-search.js'

describe('titleMatch & strict edition/DLC matching (Task 1)', () => {
  it('excludes DLC/weapon/soundtrack candidates for edition queries but allows searching DLC by name', () => {
    const skullShaker = { title: "Resident Evil 4 Deluxe Weapon: 'Skull Shaker'", type: 'dlc' }
    assert.equal(shouldExcludeSearchCandidate(skullShaker, 'Resident Evil 4 Deluxe Edition'), true)
    assert.equal(shouldExcludeSearchCandidate(skullShaker, 'Skull Shaker'), false)

    const ost = { title: 'Hades Original Soundtrack', type: 'game' }
    assert.equal(isAddonOrDlcTitle(ost.title), true)
    assert.equal(shouldExcludeSearchCandidate(ost, 'Hades Deluxe Edition'), true)
    assert.equal(shouldExcludeSearchCandidate(ost, 'Hades Original Soundtrack'), false)
    assert.equal(isEditionQuery('Resident Evil 4 Deluxe Edition'), true)
  })

  it('strictMatchScore rejects DLCs, add-ons, and different editions while matching exact/year variants', () => {
    assert.equal(
      strictMatchScore('Resident Evil 4 Deluxe Edition', "Resident Evil 4 Deluxe Weapon: 'Skull Shaker'", 'dlc'),
      0
    )
    assert.equal(strictMatchScore('Elden Ring', 'Elden Ring Nightreign', 'game'), 0)
    assert.equal(strictMatchScore('Cyberpunk 2077', 'Cyberpunk 2077: Ultimate Edition', 'game'), 0)
    assert.equal(strictMatchScore('Resident Evil 4', 'Resident Evil 4 (2023)', 'game'), 2)
    assert.equal(strictMatchScore('Resident Evil 4 Deluxe Edition', 'Resident Evil 4 Ultimate Edition', 'game'), 0)
    assert.equal(normalizeTitleAndEdition('Resident Evil 4 Digital Deluxe Edition').edition, 'deluxe')
  })

  it('resolveItadId returns null rather than resolving Resident Evil 4 Deluxe Edition to Skull Shaker DLC', async () => {
    const mockClient = {
      async lookupGame() {
        return {
          found: true,
          game: { id: 'dlc-id', title: "Resident Evil 4 Deluxe Weapon: 'Skull Shaker'", type: 'dlc' },
        }
      },
      async searchGames() {
        return [
          { id: 'dlc-id', title: "Resident Evil 4 Deluxe Weapon: 'Skull Shaker'", type: 'dlc' },
          { id: 'dlc-id-2', title: "Resident Evil 4 Deluxe Weapon: 'Sentinel Nine'", type: 'dlc' },
        ]
      },
    }
    const id = await resolveItadId(mockClient, 'Resident Evil 4 Deluxe Edition')
    assert.equal(id, null)
  })

  it('resolveItadId still resolves a DLC when searched by its own DLC name', async () => {
    const mockClient = {
      async lookupGame() {
        return {
          found: true,
          game: { id: 'dlc-id', title: "Resident Evil 4 Deluxe Weapon: 'Skull Shaker'", type: 'dlc' },
        }
      },
      async searchGames() {
        return [{ id: 'dlc-id', title: "Resident Evil 4 Deluxe Weapon: 'Skull Shaker'", type: 'dlc' }]
      },
    }
    const id = await resolveItadId(mockClient, "Resident Evil 4 Deluxe Weapon: 'Skull Shaker'")
    assert.equal(id, 'dlc-id')
  })

  it('matchDealForGame never matches a base game to a DLC or soundtrack', () => {
    const deals = [
      { title: 'Resident Evil 4 - Separate Ways', type: 'dlc', price: 624, cut: 20 },
      { title: 'Resident Evil 4 Deluxe Edition', type: 'game', price: 1999, cut: 50 },
    ]
    assert.equal(matchDealForGame({ title: 'Resident Evil 4' }, deals), null)
    assert.equal(matchDealForGame({ title: 'Resident Evil 4 Deluxe Edition' }, deals)?.price, 1999)
  })

  it('api/itad-search excludes Skull Shaker DLC for Deluxe Edition query, allows Skull Shaker by name, and expands GTA V alias', async () => {
    const searchedQueries = []
    const handler = createItadSearchHandler({
      getApiKey: () => 'test-key',
      createClientImpl: () => ({
        async searchGames(q) {
          searchedQueries.push(q)
          if (q.includes('resident evil 4')) {
            return [{ id: 'dlc-1', title: "Resident Evil 4 Deluxe Weapon: 'Skull Shaker'", type: 'dlc' }]
          }
          if (q.includes('skull shaker')) {
            return [{ id: 'dlc-1', title: "Resident Evil 4 Deluxe Weapon: 'Skull Shaker'", type: 'dlc' }]
          }
        if (q.includes('grand theft auto v')) {
          return [
            { id: 'gta-legacy', title: 'Grand Theft Auto V', type: 'game' },
            { id: 'gta-enh', title: 'Grand Theft Auto V Enhanced', type: 'game' },
          ]
        }
        if (q.includes('cyberpunk 2077')) {
          return [
            { id: 'cp-ult', title: 'Cyberpunk 2077: Ultimate Edition', type: 'bundle' },
            { id: 'cp-base', title: 'Cyberpunk 2077', type: 'game' },
          ]
        }
        return []
      },
      async fetchPrices() {
        return []
      },
      async lookupShopGameIds() {
        return {}
      },
      getRequestsUsed() {
        return 1
      },
    }),
    fetchPricesImpl: async (_client, ids) => {
      if (ids.includes('gta-enh')) {
        return [
          {
            id: 'gta-enh',
            deals: [
              {
                shop: { id: 61, name: 'Steam' },
                price: { amount: 1199, currency: 'INR' },
                regular: { amount: 2499, currency: 'INR' },
                cut: 52,
                url: 'https://store.steampowered.com/app/3240220/',
              },
            ],
          },
        ]
      }
      if (ids.includes('cp-base')) {
        return [
          {
            id: 'cp-base',
            deals: [
              {
                shop: { id: 61, name: 'Steam' },
                price: { amount: 899, currency: 'INR' },
                regular: { amount: 2999, currency: 'INR' },
                cut: 70,
                url: 'https://store.steampowered.com/app/1091500/',
              },
            ],
          },
          {
            id: 'cp-ult',
            deals: [
              {
                shop: { id: 61, name: 'Steam' },
                price: { amount: 1599, currency: 'INR' },
                regular: { amount: 3999, currency: 'INR' },
                cut: 60,
                url: 'https://store.steampowered.com/sub/1234/',
              },
            ],
          },
        ]
      }
      return []
    },
  })

    const mockRes = () => ({
      statusCode: 200,
      headers: {},
      body: null,
      setHeader() {},
      status(c) { this.statusCode = c; return this },
      json(b) { this.body = b; return this },
    })

    const resEdition = mockRes()
    await handler({ method: 'GET', query: { q: 'Resident Evil 4 Deluxe Edition' }, headers: {} }, resEdition)
    assert.equal(resEdition.statusCode, 200)
    assert.equal(resEdition.body.results.length, 0)

    const resDlc = mockRes()
    await handler({ method: 'GET', query: { q: 'Skull Shaker' }, headers: {} }, resDlc)
    assert.equal(resDlc.statusCode, 200)
    assert.equal(resDlc.body.results.length, 1)
    assert.equal(resDlc.body.results[0].title, "Resident Evil 4 Deluxe Weapon: 'Skull Shaker'")

    const resGta = mockRes()
    await handler({ method: 'GET', query: { q: 'GTA V' }, headers: {} }, resGta)
    assert.equal(resGta.statusCode, 200)
    assert.ok(searchedQueries.includes('grand theft auto v'))
    assert.equal(resGta.body.results[0].title, 'Grand Theft Auto V Enhanced')
    assert.equal(resGta.body.results[1].title, 'Grand Theft Auto V')

    const resCp = mockRes()
    await handler({ method: 'GET', query: { q: 'Cyberpunk 2077' }, headers: {} }, resCp)
    assert.equal(resCp.statusCode, 200)
    assert.equal(resCp.body.results[0].title, 'Cyberpunk 2077')
  })

  it('mergeAndRankLiveResults ranks priced GTA V Enhanced above unpriced legacy listing', async () => {
    const { mergeAndRankLiveResults } = await import('../liveSearch.js')
    const ranked = mergeAndRankLiveResults(
      [],
      [
        { id: 'gta-legacy', itadId: 'gta-legacy', title: 'Grand Theft Auto V', type: 'game', priceInfo: { state: 'no_deal' } },
        { id: 'gta-enh', itadId: 'gta-enh', title: 'Grand Theft Auto V Enhanced', type: 'game', priceInfo: { state: 'sale', price: 1199, cut: 52, store: 'Steam' } },
      ],
      'Grand Theft Auto V',
      8
    )
    assert.equal(ranked[0].title, 'Grand Theft Auto V Enhanced')
    assert.equal(ranked[1].title, 'Grand Theft Auto V')
  })
})
