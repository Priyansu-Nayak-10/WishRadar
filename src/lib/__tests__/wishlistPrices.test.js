import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildNeededWishlistPriceItems,
  fetchWishlistPricesInBatches,
  isWishlistPriceChecked,
} from '../wishlistPrices.js'
import { titleKey } from '../wishlistAlerts.js'

function makeGames(count) {
  return Array.from({ length: count }, (_, idx) => ({
    title: `Wishlist Game ${idx + 1}`,
    platform: 'PC',
  }))
}

describe('wishlistPrices sequential batching (AUD-07)', () => {
  it('fetches 60 games sequentially in 3 batches (25 + 25 + 10) without duplicates', async () => {
    const games = [
      ...makeGames(60),
      { title: 'Wishlist Game 1', platform: 'PC' }, // duplicate should be deduped
      { title: 'Console Only', platform: 'PlayStation 5' }, // console skipped
    ]
    const needed = buildNeededWishlistPriceItems(games, {}, 1000)
    assert.equal(needed.length, 60)

    const batchSizes = []
    let inFlight = 0
    let maxConcurrent = 0

    const fetchImpl = async (_url, init) => {
      inFlight += 1
      maxConcurrent = Math.max(maxConcurrent, inFlight)
      await new Promise((r) => setTimeout(r, 5))
      const body = JSON.parse(init.body)
      const titles = body.titles || []
      batchSizes.push(titles.length)
      const prices = {}
      for (const t of titles) {
        prices[t] = {
          itadId: `id-${titleKey(t)}`,
          deal: t === 'Wishlist Game 60' ? { price: 499, regular: 999, cut: 50, store: 'Steam' } : null,
        }
      }
      inFlight -= 1
      return {
        ok: true,
        status: 200,
        json: async () => ({ prices }),
      }
    }

    const result = await fetchWishlistPricesInBatches({
      needed,
      initialCache: {},
      fetchImpl,
      nowFn: () => 2000,
    })

    assert.equal(maxConcurrent, 1, 'Batches must run strictly sequentially')
    assert.deepEqual(batchSizes, [25, 25, 10])
    assert.equal(result.batchesSent, 3)
    assert.equal(result.rateLimited, false)
    assert.equal(result.error, null)
    assert.equal(Object.keys(result.cache).length, 60)
    assert.equal(result.cache[titleKey('Wishlist Game 60')].deal.cut, 50)

    // Subsequent check with fresh cache produces 0 needed items (no looping)
    const nextNeeded = buildNeededWishlistPriceItems(games, result.cache, 2500)
    assert.equal(nextNeeded.length, 0)
  })

  it('stops on 429 rate limit and leaves unchecked games marked as unchecked (never "No active deal")', async () => {
    const games = makeGames(60)
    const needed = buildNeededWishlistPriceItems(games, {}, 1000)

    let calls = 0
    const fetchImpl = async (_url, init) => {
      calls += 1
      if (calls === 2) {
        return { ok: false, status: 429, json: async () => ({ error: 'Too many requests' }) }
      }
      const body = JSON.parse(init.body)
      const prices = {}
      for (const t of body.titles) {
        prices[t] = { itadId: `id-${titleKey(t)}`, deal: null }
      }
      return { ok: true, status: 200, json: async () => ({ prices }) }
    }

    const result = await fetchWishlistPricesInBatches({
      needed,
      initialCache: {},
      fetchImpl,
      nowFn: () => 2000,
    })

    assert.equal(calls, 2, 'Should stop immediately after 429 and not attempt batch 3')
    assert.equal(result.rateLimited, true)
    assert.equal(result.batchesSent, 1)

    // First 25 games were checked; games 26..60 were NOT checked
    assert.equal(isWishlistPriceChecked(games[0], result.cache, null), true)
    assert.equal(isWishlistPriceChecked(games[24], result.cache, null), true)
    assert.equal(isWishlistPriceChecked(games[25], result.cache, null), false)
    assert.equal(isWishlistPriceChecked(games[59], result.cache, null), false)
  })
})
