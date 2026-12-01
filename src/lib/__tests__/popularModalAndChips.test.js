import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'
import { formatStoreName } from '../dealsData.js'
import { resolveGameOffer } from '../gameOffer.js'
import { mapCatalogGameToModalInput } from '../gameCardMapper.js'

describe('Popular Games simplified cards, formatStoreName hardening, and modal parity', () => {
  let viteServer

  before(async () => {
    viteServer = await createServer({
      server: { middlewareMode: true },
      appType: 'custom',
      logLevel: 'silent',
    })
  })

  after(async () => {
    if (viteServer) await viteServer.close()
  })

  describe('formatStoreName', () => {
    it('handles strings, objects, numeric/string shop IDs, null, undefined, and unknown shapes without throwing', () => {
      assert.equal(formatStoreName('Steam'), 'Steam')
      assert.equal(formatStoreName('Epic Game Store'), 'Epic')
      assert.equal(formatStoreName('Origin'), 'EA Store')
      assert.equal(formatStoreName('Xbox'), 'Microsoft Store')

      assert.equal(formatStoreName({ id: 1, name: 'Epic Game Store' }), 'Epic')
      assert.equal(formatStoreName({ store: { name: 'Steam' } }), 'Steam')
      assert.equal(formatStoreName(61), 'Steam')
      assert.equal(formatStoreName('16'), 'Epic')
      assert.equal(formatStoreName(52), 'EA Store')
      assert.equal(formatStoreName('48'), 'Microsoft Store')

      assert.equal(formatStoreName(null), '')
      assert.equal(formatStoreName(undefined), '')
      assert.equal(formatStoreName({}), '')
      assert.equal(formatStoreName(999999), '')
      assert.equal(formatStoreName(true), '')
    })
  })

  describe('resolveGameOffer with RAWG store objects', () => {
    it('does not throw when game.stores contains RAWG { store: { id, name } } objects', () => {
      const rawgGame = {
        id: 3498,
        name: 'Grand Theft Auto V',
        stores: [{ id: 1, store: { id: 1, name: 'Steam', slug: 'steam' } }],
        platforms: [{ platform: { name: 'PC' } }],
      }
      const offer = resolveGameOffer(rawgGame, {})
      assert.ok(offer)
      assert.notEqual(offer.type, 'error')
    })
  })

  describe('mapCatalogGameToModalInput', () => {
    it('normalizes a RAWG Popular Game into the search modal shape without raw RAWG store objects', () => {
      const rawgGame = {
        id: 3328,
        name: 'The Witcher 3: Wild Hunt',
        slug: 'the-witcher-3-wild-hunt',
        background_image: 'https://img.example.com/w3.jpg',
        released: '2015-05-18',
        rating: 4.66,
        genres: [{ name: 'RPG' }],
        parent_platforms: [{ platform: { name: 'PC' } }],
        stores: [{ id: 1, store: { id: 1, name: 'Steam' } }],
      }
      const mapped = mapCatalogGameToModalInput(rawgGame)
      assert.equal(mapped.rawgId, 3328)
      assert.equal(mapped.title, 'The Witcher 3: Wild Hunt')
      assert.deepEqual(mapped.stores, [])
      assert.equal(mapped.bestPrice, null)
    })
  })

  describe('PopularGameCard simplified design & skeleton parity', () => {
    it('renders identical structure with zero price elements and always labels the button "Check price"', async () => {
      const { PopularGameCard } = await viteServer.ssrLoadModule('/src/components/PopularGamesSection.jsx')

      const noopActions = () => ({
        owned: false,
        wishlisted: false,
        onToggleWishlist: () => {},
        onToggleOwned: () => {},
      })

      const html = renderToString(
        React.createElement(PopularGameCard, {
          game: {
            id: 3328,
            name: 'The Witcher 3: Wild Hunt',
            background_image: 'https://img.example.com/w3.jpg',
            rating: 4.66,
            genres: [{ name: 'RPG' }],
            parent_platforms: [{ platform: { name: 'PC' } }],
          },
          rank: 1,
          getGameActions: noopActions,
        })
      )

      assert.ok(html.includes('wr-fullbleed-card'))
      assert.ok(html.includes('#1'))
      assert.ok(html.includes('Check price'))
      assert.ok(!html.includes('View deal'))
      assert.ok(!html.includes('Live store price'))
      assert.ok(!html.includes('wr-price-sale'))
      assert.ok(!html.includes('wr-price-old'))
      assert.ok(!html.includes('wr-badge--discount'))

      const skelHtml = renderToString(React.createElement(PopularGameCard, { loading: true }))
      assert.ok(skelHtml.includes('wr-fullbleed-card--skeleton'))
      assert.ok(skelHtml.includes('popular-game-card__skel-rank'))
      assert.ok(skelHtml.includes('popular-game-card__skel-title'))
      assert.ok(skelHtml.includes('popular-game-card__skel-meta'))
      assert.ok(skelHtml.includes('popular-game-card__skel-platforms'))
      assert.ok(skelHtml.includes('popular-game-card__skel-cta'))
    })

    it('PopularGamesSection triggers zero /api/itad-prices requests or wr_pop_deal_ cache', () => {
      const src = fs.readFileSync(
        path.resolve(process.cwd(), 'src/components/PopularGamesSection.jsx'),
        'utf8'
      )
      assert.ok(!src.includes('/api/itad-prices'))
      assert.ok(!src.includes('wr_pop_deal_'))
      assert.ok(!src.includes('matchDealForGame'))
    })
  })
})
