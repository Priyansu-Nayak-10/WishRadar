import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { resolveInitialRouteTab, getRouteTitle, TABS } from '../appRoutes.js'

describe('appRoutes helpers (AUD-13)', () => {
  it('exposes the 5 primary navigation tabs', () => {
    assert.deepEqual(
      TABS.map((t) => t.id),
      ['discover', 'free', 'deals', 'wishlist', 'news']
    )
  })

  it('resolves known paths, legacy aliases, and unknown routes to not-found', () => {
    assert.equal(resolveInitialRouteTab({ pathname: '/', hash: '', search: '' }), 'discover')
    assert.equal(resolveInitialRouteTab({ pathname: '/coming', hash: '', search: '' }), 'free')
    assert.equal(resolveInitialRouteTab({ pathname: '/always', hash: '', search: '' }), 'free')
    assert.equal(resolveInitialRouteTab({ pathname: '/wishlist', hash: '', search: '?tab=owned' }), 'library')
    assert.equal(resolveInitialRouteTab({ pathname: '/unknown-xyz', hash: '', search: '' }), 'not-found')
    assert.equal(resolveInitialRouteTab({ pathname: '/reset-password', hash: '', search: '' }), 'reset-password')
    assert.equal(
      resolveInitialRouteTab({ pathname: '/account', hash: '#access_token=abc&type=recovery', search: '' }),
      'reset-password'
    )
    assert.equal(
      resolveInitialRouteTab({ pathname: '/', hash: '', search: '?type=recovery' }),
      'reset-password'
    )
  })

  it('returns expected document titles for known and unknown routes', () => {
    assert.equal(getRouteTitle('deals'), 'Game Deals | WishRadar')
    assert.equal(getRouteTitle('reset-password'), 'Set New Password | WishRadar')
    assert.equal(getRouteTitle('not-found'), 'Page Not Found | WishRadar')
    assert.equal(getRouteTitle('something-else'), 'Page Not Found | WishRadar')
  })
})
