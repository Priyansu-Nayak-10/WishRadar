import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  getClaimTypeBucket,
  getClaimSecondaryBadge,
  formatComingStartBadge,
  resolveClaimUrl,
} from '../freeNowHelpers.js'

describe('freeNowHelpers (AUD-13)', () => {
  it('classifies claim type buckets and secondary badges', () => {
    assert.equal(getClaimTypeBucket({ type: 'Game' }), 'games')
    assert.equal(getClaimTypeBucket({ type: 'DLC' }), 'dlc')
    assert.equal(getClaimTypeBucket({ type: 'Early Access' }), 'early')
    assert.equal(getClaimSecondaryBadge({ type: 'Game' }), null)
    assert.equal(getClaimSecondaryBadge({ type: 'DLC' }), 'DLC')
    assert.equal(getClaimSecondaryBadge({ type: 'other' }), 'Loot')
    assert.equal(getClaimSecondaryBadge({ type: 'Beta' }), 'Early')
  })

  it('formats coming start badge and handles invalid/missing dates', () => {
    assert.equal(formatComingStartBadge(null), 'TBA')
    assert.equal(formatComingStartBadge('not-a-date'), 'TBA')
    assert.match(formatComingStartBadge('2026-12-28T16:00:00Z'), /28/)
  })

  it('resolves claim URL with slug and UUID guard', () => {
    assert.equal(resolveClaimUrl(null), '#')
    assert.equal(
      resolveClaimUrl({ open_giveaway_url: 'https://example.com/claim' }),
      'https://example.com/claim'
    )
    assert.equal(
      resolveClaimUrl({ slug: 'hades-ii' }),
      'https://store.epicgames.com/p/hades-ii'
    )
    assert.equal(
      resolveClaimUrl({
        slug: '12345678-1234-1234-1234-1234567890ab',
        gamerpower_url: 'https://gamerpower.com/g',
      }),
      'https://gamerpower.com/g'
    )
  })
})
