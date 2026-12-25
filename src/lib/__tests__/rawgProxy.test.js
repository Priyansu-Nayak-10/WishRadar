import test from 'node:test'
import assert from 'node:assert/strict'
import { createRawgHandler } from '../../../api/rawg.js'

function makeResponse() {
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      response.statusCode = code
      return response
    },
    json(value) {
      response.body = value
      return response
    },
  }
  return response
}

test('RAWG proxy uses a server key and returns only the upstream payload', async () => {
  let upstreamUrl
  const handler = createRawgHandler({
    getApiKey: () => 'server-only-key',
    fetchImpl: async (url) => {
      upstreamUrl = new URL(url)
      return { ok: true, json: async () => ({ results: [{ id: 1 }] }) }
    },
  })
  const response = makeResponse()

  await handler({
    method: 'POST',
    headers: { 'x-forwarded-for': '192.0.2.1' },
    body: {
      resource: 'games',
      params: { search: 'GTA VI', page_size: '25', platforms: '4' },
    },
  }, response)

  assert.equal(response.statusCode, 200)
  assert.equal(upstreamUrl.origin, 'https://api.rawg.io')
  assert.equal(upstreamUrl.searchParams.get('key'), 'server-only-key')
  assert.equal(upstreamUrl.searchParams.get('search'), 'GTA VI')
  assert.equal(JSON.stringify(response.body).includes('server-only-key'), false)
})

test('RAWG proxy rejects unapproved resources, parameters, and game IDs', async () => {
  let upstreamCalls = 0
  const handler = createRawgHandler({
    getApiKey: () => 'server-only-key',
    fetchImpl: async () => {
      upstreamCalls += 1
      return { ok: true, json: async () => ({}) }
    },
  })

  const badResource = makeResponse()
  await handler({ method: 'POST', headers: {}, body: { resource: 'other' } }, badResource)
  assert.equal(badResource.statusCode, 400)

  const badParams = makeResponse()
  await handler({
    method: 'POST',
    headers: {},
    body: { resource: 'games', params: { key: 'attacker-value' } },
  }, badParams)
  assert.equal(badParams.statusCode, 400)

  const badId = makeResponse()
  await handler({
    method: 'POST',
    headers: {},
    body: { resource: 'game-stores', params: { gameId: '1/../../users' } },
  }, badId)
  assert.equal(badId.statusCode, 400)

  for (const invalidGameId of [-1, 0, 1.5, NaN, true, '', '0', '1234567890123']) {
    const invalidRes = makeResponse()
    await handler({
      method: 'POST',
      headers: {},
      body: { resource: 'game-stores', gameId: invalidGameId },
    }, invalidRes)
    assert.equal(invalidRes.statusCode, 400)
  }
  assert.equal(upstreamCalls, 0)
})

test('RAWG proxy accepts numeric gameId for game-stores', async () => {
  let upstreamUrl
  const handler = createRawgHandler({
    getApiKey: () => 'server-only-key',
    fetchImpl: async (url) => {
      upstreamUrl = new URL(url)
      return { ok: true, json: async () => ({ results: [] }) }
    },
  })
  const response = makeResponse()
  await handler({
    method: 'POST',
    headers: { 'x-forwarded-for': '192.0.2.2' },
    body: { resource: 'game-stores', gameId: 3498 },
  }, response)

  assert.equal(response.statusCode, 200)
  assert.equal(upstreamUrl.pathname, '/api/games/3498/stores')
})

test('RAWG proxy reports missing server configuration without exposing credentials', async () => {
  const handler = createRawgHandler({ getApiKey: () => '' })
  const response = makeResponse()

  await handler({
    method: 'POST',
    headers: {},
    body: { resource: 'games', params: { page_size: '10' } },
  }, response)

  assert.equal(response.statusCode, 503)
  assert.match(response.body.error, /temporarily unavailable/i)
})

test('RAWG proxy rejects oversized requests before calling the upstream API', async () => {
  let upstreamCalls = 0
  const handler = createRawgHandler({
    getApiKey: () => 'server-only-key',
    fetchImpl: async () => {
      upstreamCalls += 1
      return { ok: true, json: async () => ({}) }
    },
  })
  const response = makeResponse()

  await handler({
    method: 'POST',
    headers: {},
    body: { resource: 'games', params: { search: 'x'.repeat(5000) } },
  }, response)

  assert.equal(response.statusCode, 413)
  assert.equal(upstreamCalls, 0)
})
