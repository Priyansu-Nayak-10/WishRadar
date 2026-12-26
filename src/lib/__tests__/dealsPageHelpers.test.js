import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  PAGE_SIZE,
  PRICE_CAP_OPTIONS,
  DEALS_SORT_OPTIONS,
  resolveDealActions,
  buildHeroCandidates,
} from '../dealsPageHelpers.js'
import { resolveResponsivePageSize } from '../../hooks/useResponsivePageSize.js'

describe('dealsPageHelpers (AUD-13)', () => {
  it('exposes expected page size, price caps, and sort options', () => {
    assert.equal(PAGE_SIZE, 15)
    assert.equal(resolveResponsivePageSize(false, PAGE_SIZE, 14), 15)
    assert.equal(resolveResponsivePageSize(true, PAGE_SIZE, 14), 14)
    assert.equal(PRICE_CAP_OPTIONS.length, 4)
    assert.equal(DEALS_SORT_OPTIONS.length, 5)
  })

  it('resolveDealActions returns safe no-op fallback when getGameActions is missing', () => {
    const actions = resolveDealActions({ title: 'Hades' }, 'Steam', 'https://example.com', null)
    assert.equal(actions.owned, false)
    assert.equal(actions.wishlisted, false)
    assert.equal(typeof actions.onToggleOwned, 'function')
  })

  it('buildHeroCandidates prioritizes Steam header/hero and deduplicates URLs', () => {
    assert.deepEqual(buildHeroCandidates(null), [])
    const candidates = buildHeroCandidates({
      steamAppId: '1145360',
      image: 'https://cdn.cloudflare.steamstatic.com/steam/apps/1145360/header.jpg',
    })
    assert.equal(candidates[0].source, 'steam-header')
    assert.equal(candidates[1].source, 'steam-hero')
    const srcs = candidates.map((c) => c.src)
    assert.equal(new Set(srcs).size, srcs.length)
  })
})
