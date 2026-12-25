import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  formatCountdown,
  getConsoleLinks,
  resolveCardState,
  POPULAR_STARTER_GAMES,
} from '../wishlistHelpers.js'

describe('wishlistHelpers (AUD-13)', () => {
  it('exposes 4 popular starter games', () => {
    assert.equal(POPULAR_STARTER_GAMES.length, 4)
  })

  it('formatCountdown handles invalid, ended, and active timestamps', () => {
    const now = Date.parse('2026-12-25T00:00:00Z')
    assert.equal(formatCountdown('N/A', now), 'Limited Time')
    assert.equal(formatCountdown('2026-12-24T00:00:00Z', now), 'Ended')
    assert.equal(formatCountdown('2026-12-26T02:00:00Z', now), '1d 2h left')
    assert.equal(formatCountdown('2026-12-25T01:30:00Z', now), '1h 30m left')
  })

  it('getConsoleLinks matches specific console or falls back to PS + Xbox', () => {
    const psOnly = getConsoleLinks('Spider-Man', 'PlayStation 5')
    assert.deepEqual(
      psOnly.map((l) => l.label),
      ['PS Store']
    )
    const fallback = getConsoleLinks('GTA V', 'Console')
    assert.deepEqual(
      fallback.map((l) => l.label),
      ['PS Store', 'Xbox']
    )
  })

  it('resolveCardState prioritizes console, then free, then sale, then not_on_sale', () => {
    assert.equal(resolveCardState({ platform: 'PS5' }, { cut: 50, price: 999 }, null), 'console')
    assert.equal(resolveCardState({ platform: 'PC' }, null, { title: 'Hades' }), 'free')
    assert.equal(resolveCardState({ platform: 'PC' }, { cut: 100, price: 0 }, null), 'free')
    assert.equal(resolveCardState({ platform: 'PC' }, { cut: 40, price: 599 }, null), 'sale')
    assert.equal(resolveCardState({ platform: 'PC' }, null, null), 'not_on_sale')
  })
})
