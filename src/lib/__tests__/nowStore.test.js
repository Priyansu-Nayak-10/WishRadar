import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { subscribe, listeners, getSnapshot, noopSubscribe } from '../nowStore.js'

describe('nowStore subscription & snapshot logic', () => {
  it('returns numeric timestamp from getSnapshot', () => {
    const snap = getSnapshot()
    assert.equal(typeof snap, 'number')
    assert.ok(snap > 0)
  })

  it('noopSubscribe returns an unsubscribe function and does not modify listeners', () => {
    const initialSize = listeners.size
    const unsub = noopSubscribe(() => {})
    assert.equal(listeners.size, initialSize)
    assert.equal(typeof unsub, 'function')
    unsub()
    assert.equal(listeners.size, initialSize)
  })

  it('subscribe adds and removes listener from the Set', () => {
    const initialSize = listeners.size
    const listener = () => {}
    const unsubscribe = subscribe(listener)
    assert.equal(listeners.size, initialSize + 1)
    assert.ok(listeners.has(listener))

    unsubscribe()
    assert.equal(listeners.size, initialSize)
    assert.ok(!listeners.has(listener))
  })
})
