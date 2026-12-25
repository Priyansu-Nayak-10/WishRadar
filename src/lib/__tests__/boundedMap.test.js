import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createBoundedTtlMap, createIpRateLimiter } from '../boundedMap.js'

describe('boundedMap (AUD-12)', () => {
  it('evicts expired entries and enforces maxEntries LRU cap on response caches', () => {
    const cache = createBoundedTtlMap({ maxEntries: 3, getTtlMs: () => 1000 })

    cache.set('a', { time: 0, value: 1 }, 0)
    cache.set('b', { time: 500, value: 2 }, 500)
    cache.set('c', { time: 600, value: 3 }, 600)
    assert.equal(cache.size, 3)

    // Reading 'b' refreshes its LRU position; adding 'd' at t=1100 prunes expired 'a'
    assert.equal(cache.get('b', 900)?.value, 2)
    cache.set('d', { time: 1100, value: 4 }, 1100)
    assert.equal(cache.get('a', 1100), undefined)
    assert.equal(cache.size, 3)

    // Adding 'e' when none are expired evicts oldest ('c')
    cache.set('e', { time: 1150, value: 5 }, 1150)
    assert.equal(cache.size, 3)
    assert.equal(cache.get('c', 1150), undefined)
    assert.equal(cache.get('b', 1150)?.value, 2)
    assert.equal(cache.get('d', 1150)?.value, 4)
    assert.equal(cache.get('e', 1150)?.value, 5)
  })

  it('caps IP rate-limiter Map size and resets after window expiry', () => {
    const limiter = createIpRateLimiter({ windowMs: 1000, maxRequests: 2, maxEntries: 3 })

    assert.equal(limiter.isRateLimited('1.1.1.1', 0), false)
    assert.equal(limiter.isRateLimited('1.1.1.1', 100), false)
    assert.equal(limiter.isRateLimited('1.1.1.1', 200), true)

    assert.equal(limiter.isRateLimited('2.2.2.2', 200), false)
    assert.equal(limiter.isRateLimited('3.3.3.3', 200), false)
    assert.equal(limiter.isRateLimited('4.4.4.4', 200), false)
    assert.equal(limiter.size, 3)

    // Window expired for all -> resets cleanly
    assert.equal(limiter.isRateLimited('1.1.1.1', 2000), false)
  })
})
