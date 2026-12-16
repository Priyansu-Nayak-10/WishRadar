import test from 'node:test'
import assert from 'node:assert/strict'
import { createItadPricesHandler } from '../../../api/itad-prices.js'
import { createItadSearchHandler } from '../../../api/itad-search.js'
import { createRawgHandler } from '../../../api/rawg.js'

function makeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) {
      res.headers[name.toLowerCase()] = value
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

test('itad-prices returns generic 502 without leaking upstream error message and sets no-store', async () => {
  const handler = createItadPricesHandler({
    getApiKey: () => 'test-key',
    createClientImpl: () => ({ lookupShopGameIds: async () => ({}) }),
    resolveItadIdImpl: async () => {
      throw new Error('SECRET_INTERNAL_STACK_12345')
    },
  })
  const res = makeRes()
  await handler(
    { method: 'POST', headers: { 'x-forwarded-for': '10.0.0.1' }, body: { titles: ['Portal 2'] } },
    res
  )
  assert.equal(res.statusCode, 502)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(res.body.error, 'Upstream service unavailable.')
  assert.equal(JSON.stringify(res.body).includes('SECRET_INTERNAL_STACK_12345'), false)
})

test('itad-search returns generic 502 without leaking upstream error message and sets no-store', async () => {
  const handler = createItadSearchHandler({
    getApiKey: () => 'test-key',
    createClientImpl: () => ({
      searchGames: async () => {
        throw new Error('RAW_UPSTREAM_TIMEOUT_XYZ')
      },
    }),
  })
  const res = makeRes()
  await handler(
    { method: 'GET', headers: { 'x-forwarded-for': '10.0.0.2' }, query: { q: 'witcher' } },
    res
  )
  assert.equal(res.statusCode, 502)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(res.body.error, 'Upstream service unavailable.')
  assert.equal(JSON.stringify(res.body).includes('RAW_UPSTREAM_TIMEOUT_XYZ'), false)
})

test('Cache-Control headers: public on 200s and no-store on 4xx/429/5xx across all 3 endpoints', async () => {
  const pricesHandler = createItadPricesHandler({
    getApiKey: () => 'test-key',
    createClientImpl: () => ({ lookupShopGameIds: async () => ({}) }),
    fetchPricesImpl: async () => [],
  })
  const p200 = makeRes()
  await pricesHandler({ method: 'POST', headers: { 'x-forwarded-for': '10.0.0.3' }, body: { ids: ['id-1'] } }, p200)
  assert.equal(p200.statusCode, 200)
  assert.equal(p200.headers['cache-control'], 'public, s-maxage=300, stale-while-revalidate=600')

  const p405 = makeRes()
  await pricesHandler({ method: 'DELETE', headers: { 'x-forwarded-for': '10.0.0.3' } }, p405)
  assert.equal(p405.statusCode, 405)
  assert.equal(p405.headers['cache-control'], 'no-store')

  const searchHandler = createItadSearchHandler({
    getApiKey: () => 'test-key',
    createClientImpl: () => ({ searchGames: async () => [], getRequestsUsed: () => 1 }),
  })
  const s200 = makeRes()
  await searchHandler({ method: 'GET', headers: { 'x-forwarded-for': '10.0.0.4' }, query: { q: 'hades' } }, s200)
  assert.equal(s200.statusCode, 200)
  assert.equal(s200.headers['cache-control'], 'public, s-maxage=300, stale-while-revalidate=600')

  const rawgHandler = createRawgHandler({
    getApiKey: () => 'test-key',
    fetchImpl: async () => ({ ok: true, json: async () => ({ results: [] }) }),
  })
  const r200 = makeRes()
  await rawgHandler(
    { method: 'POST', headers: { 'x-forwarded-for': '10.0.0.5' }, body: { resource: 'games', params: { search: 'hades' } } },
    r200
  )
  assert.equal(r200.statusCode, 200)
  assert.equal(r200.headers['cache-control'], 'public, s-maxage=3600, stale-while-revalidate=86400')

  const rawg429 = createRawgHandler({
    getApiKey: () => 'test-key',
    fetchImpl: async () => ({ ok: false, status: 429 }),
  })
  const r429 = makeRes()
  await rawg429(
    { method: 'POST', headers: { 'x-forwarded-for': '10.0.0.6' }, body: { resource: 'games', params: { search: 'hades' } } },
    r429
  )
  assert.equal(r429.statusCode, 429)
  assert.equal(r429.headers['cache-control'], 'no-store')
})

test('itad-prices enforces global upstream budget cap (30 calls/min) and resets in next window', async () => {
  let now = 1_000_000
  let upstreamCalls = 0
  const handler = createItadPricesHandler({
    nowFn: () => now,
    getApiKey: () => 'test-key',
    createClientImpl: () => ({ lookupShopGameIds: async () => ({}) }),
    fetchPricesImpl: async () => {
      upstreamCalls += 1
      return []
    },
  })

  // Each uncached id-only lookup costs 2 upstream calls; 15 requests = 30 calls (cap)
  for (let i = 0; i < 15; i += 1) {
    const res = makeRes()
    await handler(
      { method: 'POST', headers: { 'x-forwarded-for': `10.1.0.${i}` }, body: { ids: [`id-${i}`] } },
      res
    )
    assert.equal(res.statusCode, 200)
  }
  assert.equal(upstreamCalls, 15)

  // 16th uncached request exceeds 30 calls/min -> 503 with no-store
  const overBudget = makeRes()
  await handler(
    { method: 'POST', headers: { 'x-forwarded-for': '10.1.0.99' }, body: { ids: ['id-over'] } },
    overBudget
  )
  assert.equal(overBudget.statusCode, 503)
  assert.equal(overBudget.headers['cache-control'], 'no-store')
  assert.equal(upstreamCalls, 15)

  // Advance 60s -> budget resets
  now += 60_000
  const afterReset = makeRes()
  await handler(
    { method: 'POST', headers: { 'x-forwarded-for': '10.1.0.100' }, body: { ids: ['id-after'] } },
    afterReset
  )
  assert.equal(afterReset.statusCode, 200)
  assert.equal(upstreamCalls, 16)
})
