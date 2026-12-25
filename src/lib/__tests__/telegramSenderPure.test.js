import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildDbWindowsPayload,
  buildEffectiveSettings,
  buildActionTokenRows,
  collectUniqueWishlistTitles,
  adaptDealForWishlistAlert,
} from '../../../scripts/lib/telegramSenderPure.mjs'

describe('telegramSenderPure helpers (AUD-13)', () => {
  it('buildDbWindowsPayload maps skipFirstAlert to skip_first_alert boolean', () => {
    const out = buildDbWindowsPayload([
      {
        game_key: 'epic:foo',
        title: 'Foo',
        normalized_title: 'foo',
        platform: 'Epic',
        source: 'epic',
        start_at: '2026-01-01T00:00:00Z',
        end_at: '2026-01-08T00:00:00Z',
        skipFirstAlert: 1,
        link: 'https://example.com',
        image: null,
        updated_at: '2026-01-01T00:00:00Z',
      },
    ])
    assert.equal(out.length, 1)
    assert.equal(out[0].skip_first_alert, true)
    assert.equal('skipFirstAlert' in out[0], false)
  })

  it('buildEffectiveSettings fills defaults for connections missing notification_settings', () => {
    const out = buildEffectiveSettings(
      [{ user_id: 'u1' }, { user_id: 'u2' }],
      [{ user_id: 'u1', enabled: false, mode: 'wishlist', platforms: ['Steam'], ending_hours: 3 }]
    )
    assert.equal(out.length, 2)
    assert.equal(out[0].enabled, false)
    assert.deepEqual(out[1], {
      user_id: 'u2',
      enabled: true,
      mode: 'all',
      platforms: [],
      ending_hours: 6,
      alert_sensitivity: 'good',
    })
  })

  it('buildActionTokenRows creates claim and dismiss rows', () => {
    const rows = buildActionTokenRows({
      userId: 'u1',
      window: { game_key: 'epic:x', title: 'X', platform: 'Epic', source: 'epic' },
      windowStart: '2026-01-01T00:00:00Z',
      expiresAt: '2026-01-09T00:00:00Z',
      claimToken: 'c1',
      dismissToken: 'd1',
    })
    assert.equal(rows.length, 2)
    assert.equal(rows[0].action, 'claim')
    assert.equal(rows[0].token, 'c1')
    assert.equal(rows[1].action, 'dismiss')
    assert.equal(rows[1].token, 'd1')
  })

  it('collectUniqueWishlistTitles dedupes by normalized title and skips console/inactive', () => {
    const map = collectUniqueWishlistTitles({
      wishlistRows: [
        { user_id: 'u1', title: 'Hades', platform: 'PC' },
        { user_id: 'u2', title: 'Hades', platform: 'PC' },
        { user_id: 'u1', title: 'Spider-Man', platform: 'PS5' },
        { user_id: 'u3', title: 'Celeste', platform: 'PC' },
      ],
      activeUserIds: new Set(['u1', 'u2']),
      effectiveSettings: [{ user_id: 'u1' }, { user_id: 'u2' }],
      ownedTitlesByUser: new Map(),
      normalizeTitle: (s) => s.toLowerCase(),
      shouldSendWishlistDealForUser: () => true,
      isConsoleGame: (p) => p === 'PS5',
    })
    assert.deepEqual([...map.entries()], [['hades', 'Hades']])
  })

  it('adaptDealForWishlistAlert converts ITAD deal fields cleanly', () => {
    assert.deepEqual(
      adaptDealForWishlistAlert({ price: 0, cut: 100, historyLow: 0 }),
      { isFree: true, salePrice: 0, price: 0, savings: 100, lowestPrice: 0 }
    )
    assert.deepEqual(
      adaptDealForWishlistAlert({ price: 499, cut: 50, historyLow: 399 }),
      { isFree: false, salePrice: 499, price: 499, savings: 50, lowestPrice: 399 }
    )
  })
})
