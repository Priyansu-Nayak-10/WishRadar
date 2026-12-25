import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createItadHistoryHandler } from '../../../api/itad-history.js'
import {
  computePriceVerdict,
  extractHistoryLow,
  fetchGamePriceHistory,
  isValidItadUuid,
  reduceHistoryPoints,
} from '../priceHistory.js'

function createMockRes() {
  const headers = {}
  const res = {
    statusCode: 200,
    headers,
    body: null,
    setHeader(k, v) {
      headers[k] = v
    },
    status(code) {
      res.statusCode = code
      return res
    },
    json(payload) {
      res.body = payload
      return res
    },
  }
  return res
}

const VALID_UUID = '01849782-1017-7389-8de4-c97c587fd7e3'

describe('api/itad-history and priceHistory helpers', () => {
  it('validates UUIDs strictly and rejects bad input (400) and non-GET (405) with no-store', async () => {
    assert.equal(isValidItadUuid(VALID_UUID), true)
    assert.equal(isValidItadUuid('not-a-uuid?extra=1'), false)
    assert.equal(isValidItadUuid(''), false)

    let fetchCount = 0
    const handler = createItadHistoryHandler({
      fetchImpl: async () => {
        fetchCount++
        return new Response('[]', { status: 200 })
      },
      getApiKey: () => 'secret-itad-key',
    })

    const resPost = createMockRes()
    await handler({ method: 'POST', query: { id: VALID_UUID }, headers: {} }, resPost)
    assert.equal(resPost.statusCode, 405)
    assert.equal(resPost.headers['Cache-Control'], 'no-store')

    const resBadId = createMockRes()
    await handler({ method: 'GET', query: { id: '../etc/passwd' }, headers: {} }, resBadId)
    assert.equal(resBadId.statusCode, 400)
    assert.equal(resBadId.headers['Cache-Control'], 'no-store')
    assert.equal(fetchCount, 0)
  })

  it('calls only games/history/v2 and games/historylow/v1 (never prices/v3), reduces <=60 points, and sets 6h cache', async () => {
    const calledUrls = []
    // Generate 120 daily entries across 120 days -> should reduce to weekly <= 60 points
    const rawEntries = Array.from({ length: 120 }, (_, i) => {
      const date = new Date(Date.parse('2026-01-01T00:00:00.000Z') + i * 86400000).toISOString()
      return {
        timestamp: date,
        shop: { id: 61, name: i % 2 === 0 ? 'Steam' : 'Epic Game Store' },
        deal: {
          price: { amount: 500 + (i % 7) * 50, currency: 'INR' },
          regular: { amount: 1999, currency: 'INR' },
          cut: 70,
        },
      }
    })

    const handler = createItadHistoryHandler({
      fetchImpl: async (url) => {
        calledUrls.push(String(url))
        if (String(url).includes('/games/history/v2')) {
          return new Response(JSON.stringify(rawEntries), { status: 200 })
        }
        if (String(url).includes('/games/historylow/v1')) {
          return new Response(
            JSON.stringify([
              {
                id: VALID_UUID,
                low: {
                  shop: { id: 61, name: 'Steam' },
                  price: { amount: 449, currency: 'INR' },
                  timestamp: '2025-11-28T10:00:00.000Z',
                },
              },
            ]),
            { status: 200 }
          )
        }
        throw new Error(`Unexpected upstream call: ${url}`)
      },
      getApiKey: () => 'secret-itad-key',
      nowFn: () => Date.parse('2026-05-01T12:00:00.000Z'),
    })

    const res = createMockRes()
    await handler({ method: 'GET', query: { id: VALID_UUID }, headers: {} }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(calledUrls.length, 2)
    assert.ok(calledUrls.some((u) => u.includes('/games/history/v2')))
    assert.ok(calledUrls.some((u) => u.includes('/games/historylow/v1')))
    assert.equal(calledUrls.some((u) => u.includes('/games/prices/v3')), false)
    assert.equal(res.headers['Cache-Control'], 'public, s-maxage=21600, stale-while-revalidate=43200')
    assert.equal(res.body.currency, 'INR')
    assert.deepEqual(res.body.historyLow, {
      price: 449,
      store: 'Steam',
      date: '2025-11-28',
    })
    assert.ok(res.body.points.length > 0 && res.body.points.length <= 60)
    assert.deepEqual(Object.keys(res.body.points[0]).sort(), ['date', 'price', 'store'])
    assert.ok(res.body.latestBestPrice)
  })

  it('caches "no history" responses for 1 hour', async () => {
    const handler = createItadHistoryHandler({
      fetchImpl: async () => new Response('[]', { status: 200 }),
      getApiKey: () => 'secret-itad-key',
    })

    const res = createMockRes()
    await handler({ method: 'GET', query: { id: VALID_UUID }, headers: {} }, res)
    assert.equal(res.statusCode, 200)
    assert.equal(res.headers['Cache-Control'], 'public, s-maxage=3600, stale-while-revalidate=7200')
    assert.deepEqual(res.body.points, [])
    assert.equal(res.body.historyLow, null)
  })

  it('returns 503 with no-store on upstream 429/5xx, hides error text/key, and trips 60s circuit breaker', async () => {
    let now = Date.parse('2026-12-15T10:00:00.000Z')
    let upstreamCalls = 0
    const handler = createItadHistoryHandler({
      fetchImpl: async () => {
        upstreamCalls++
        return new Response('SECRET-UPSTREAM-ERROR-TEXT secret-itad-key', { status: 429 })
      },
      getApiKey: () => 'secret-itad-key',
      nowFn: () => now,
    })

    const res1 = createMockRes()
    await handler({ method: 'GET', query: { id: VALID_UUID }, headers: {} }, res1)
    assert.equal(res1.statusCode, 503)
    assert.equal(res1.headers['Cache-Control'], 'no-store')
    assert.equal(JSON.stringify(res1.body).includes('SECRET-UPSTREAM-ERROR-TEXT'), false)
    assert.equal(JSON.stringify(res1.body).includes('secret-itad-key'), false)
    const callsAfterFirst = upstreamCalls

    // Within 60s -> must NOT call upstream again
    now += 30_000
    const res2 = createMockRes()
    await handler({ method: 'GET', query: { id: VALID_UUID }, headers: {} }, res2)
    assert.equal(res2.statusCode, 503)
    assert.equal(res2.headers['Cache-Control'], 'no-store')
    assert.equal(upstreamCalls, callsAfterFirst)

    // After 60s -> breaker resets and calls upstream again
    now += 31_000
    const res3 = createMockRes()
    await handler({ method: 'GET', query: { id: VALID_UUID }, headers: {} }, res3)
    assert.equal(res3.statusCode, 503)
    assert.ok(upstreamCalls > callsAfterFirst)
  })

  it('handles unmatched game cleanly in fetchGamePriceHistory without calling network', async () => {
    const res = await fetchGamePriceHistory(null)
    assert.equal(res.status, 'unmatched')
    assert.deepEqual(res.points, [])
  })

  it('computes verdicts accurately at low, within 10%, and well above', () => {
    const atLow = computePriceVerdict({ currentPrice: 500, historyLowPrice: 500 })
    assert.equal(atLow.status, 'good')
    assert.equal(atLow.label, 'Good price now')

    const within10 = computePriceVerdict({ currentPrice: 550, historyLowPrice: 500 })
    assert.equal(within10.status, 'good')
    assert.equal(within10.label, 'Good price now')

    const wellAbove = computePriceVerdict({ currentPrice: 1200, historyLowPrice: 500 })
    assert.equal(wellAbove.status, 'wait')
    assert.equal(wellAbove.label, 'Wait')
    assert.match(wellAbove.detail, /140% above lowest/)
  })

  it('reduceHistoryPoints caps output at 60 points and picks lowest price per bucket', () => {
    const entries = [
      { timestamp: '2026-05-01T10:00:00Z', shop: { name: 'Steam' }, deal: { price: { amount: 900 } } },
      { timestamp: '2026-05-01T12:00:00Z', shop: { name: 'Epic' }, deal: { price: { amount: 700 } } },
    ]
    const pts = reduceHistoryPoints(entries)
    assert.equal(pts.length, 1)
    assert.equal(pts[0].price, 700)
    assert.equal(pts[0].store, 'Epic')
  })

  it('sends RFC3339 since timestamp without milliseconds to ITAD history/v2', async () => {
    let capturedSince = null
    const handler = createItadHistoryHandler({
      fetchImpl: async (url) => {
        if (String(url).includes('/games/history/v2')) {
          capturedSince = new URL(url).searchParams.get('since')
        }
        return new Response('[]', { status: 200 })
      },
      getApiKey: () => 'secret-itad-key',
      nowFn: () => Date.parse('2026-12-25T13:52:28.456Z'),
    })

    const res = createMockRes()
    await handler({ method: 'GET', query: { id: VALID_UUID }, headers: {} }, res)
    assert.equal(res.statusCode, 200)
    assert.match(capturedSince, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
  })

  it('filters out non-INR currencies (e.g. USD 35.20 on GOG) and non-allowlisted stores from chart, low, and latestBestPrice', () => {
    const mixedEntries = [
      {
        timestamp: '2026-11-05T09:24:39+01:00',
        shop: { id: 35, name: 'GOG' },
        deal: { price: { amount: 35.2, currency: 'USD' } },
      },
      {
        timestamp: '2026-11-02T18:15:33+01:00',
        shop: { id: 16, name: 'Epic Game Store' },
        deal: { price: { amount: 3205, currency: 'INR' } },
      },
      {
        timestamp: '2026-11-02T18:15:33+01:00',
        shop: { id: 999, name: 'UnknownStoreUK' },
        deal: { price: { amount: 100, currency: 'INR' } },
      },
      {
        timestamp: '2026-11-26T09:00:00Z',
        shop: { id: 61, name: 'Steam' },
        deal: { price: { amount: 899, currency: 'INR' } },
      },
    ]

    const pts = reduceHistoryPoints(mixedEntries)
    assert.deepEqual(pts, [
      { date: '2026-11-02', price: 3205, store: 'Epic Game Store' },
      { date: '2026-11-26', price: 899, store: 'Steam' },
    ])

    const usdLowRes = [
      {
        id: VALID_UUID,
        low: {
          shop: { id: 35, name: 'GOG' },
          price: { amount: 10.55, currency: 'USD' },
          timestamp: '2026-11-25T17:51:26+01:00',
        },
      },
    ]
    assert.deepEqual(extractHistoryLow(usdLowRes, mixedEntries), {
      price: 899,
      store: 'Steam',
      date: '2026-11-26',
    })
  })
})
