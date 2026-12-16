import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  mapDealToModalInput,
  mapComingSoonToModalInput,
  mapSavedGameToModalInput,
} from '../modalInputs.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const srcDir = path.resolve(__dirname, '../..')

function readSrc(relPath) {
  return fs.readFileSync(path.join(srcDir, relPath), 'utf8')
}

describe('cardOpensDetail (UNW-03 / IMP-02)', () => {
  it('mapDealToModalInput normalizes deal fields cleanly without NaN or undefined', () => {
    const out = mapDealToModalInput({
      itadId: '018d-test',
      title: 'Tomb Raider',
      steamAppId: '203160',
      image: 'https://example.com/tr.jpg',
      reviewPercent: 95,
      shop: { name: 'Epic Games Store' },
      directUrl: 'https://store.epicgames.com/p/tomb-raider',
    })
    assert.equal(out.name, 'Tomb Raider')
    assert.equal(out.title, 'Tomb Raider')
    assert.equal(out.itadId, '018d-test')
    assert.equal(out.steamAppId, '203160')
    assert.equal(out.rating, 4.8)
    assert.equal(out.stores[0].url, 'https://store.epicgames.com/p/tomb-raider')
  })

  it('mapComingSoonToModalInput marks coming soon and preserves releaseLabel', () => {
    const out = mapComingSoonToModalInput(
      { id: '123', title: 'Next Epic Freebie', slug: 'next-freebie', startDate: '2099-01-01T15:00:00Z' },
      { isGiveaway: true, releaseLabel: 'Jan 1' }
    )
    assert.equal(out.isComingSoon, true)
    assert.equal(out.isUpcomingGiveaway, true)
    assert.equal(out.releaseLabel, 'Jan 1')
    assert.equal(out.stores[0].name, 'Epic Games Store')
  })

  it('mapSavedGameToModalInput handles wishlist/library games without a current deal', () => {
    const out = mapSavedGameToModalInput(
      { title: 'Hollow Knight', platform: 'Steam', source: 'manual' },
      { source: 'library' }
    )
    assert.equal(out.name, 'Hollow Knight')
    assert.equal(out.itadId, null)
    assert.deepEqual(out.platforms, ['Steam'])
    assert.equal(out.source, 'manual')
  })

  it('every card component uses the shared wr-card-open-btn pattern with no nested interactive article', () => {
    const searchCard = readSrc('components/SearchResultCard.jsx')
    assert.equal(searchCard.includes('role="button"'), false)
    assert.ok(searchCard.includes('wr-card-open-btn'))

    for (const file of [
      'components/DealCard.jsx',
      'components/ComingSoonSection.jsx',
      'components/PopularGamesSection.jsx',
      'pages/FreeNow.jsx',
      'pages/Deals.jsx',
      'pages/Wishlist.jsx',
      'pages/Library.jsx',
    ]) {
      const code = readSrc(file)
      assert.ok(code.includes('wr-card-open-btn'), `${file} should use wr-card-open-btn`)
    }
  })

  it('App.jsx and Discover.jsx wire handleOpenGameDetail to all pages and sections', () => {
    const app = readSrc('App.jsx')
    assert.ok(app.includes('<Deals') && app.includes('onOpenGameDetail={handleOpenGameDetail}'))
    assert.ok(app.includes('<Library') && app.includes('onOpenGameDetail={handleOpenGameDetail}'))
    assert.ok(app.includes('<Wishlist') && app.includes('onOpenGameDetail={handleOpenGameDetail}'))

    const discover = readSrc('pages/Discover.jsx')
    assert.ok(discover.includes('<TopDeals getGameActions={getGameActions} onNavigate={onNavigate} onOpenGameDetail={onOpenGameDetail} />'))
    assert.ok(discover.includes('<ComingSoonSection') && discover.includes('onOpenGameDetail={onOpenGameDetail}'))
  })

  it('GameDetailModal handles Coming Soon without rendering PriceHistorySection', () => {
    const modal = readSrc('components/GameDetailModal.jsx')
    assert.ok(modal.includes('isComingSoon'))
    assert.ok(modal.includes('!(isComingSoon && offer.type !== \'deal\' && offer.type !== \'price\')'))
    assert.ok(modal.includes('isComingSoon ? releaseInfo : \'No active deals right now\''))
  })
})
