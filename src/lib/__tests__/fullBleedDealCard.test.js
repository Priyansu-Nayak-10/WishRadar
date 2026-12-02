import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'
import { buildCardImageCandidates, getTitleFallbackStyle } from '../cardImages.js'
import { selectDealBadges, formatShortDealTime } from '../dealsData.js'

describe('FullBleedCard & DealCard full-bleed redesign', () => {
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

  describe('image priority chain (a -> b -> c)', () => {
    it('puts Steam 600x900 portrait art first, then metadata image, then Steam header', () => {
      const candidates = buildCardImageCandidates({
        steamAppId: '1174180',
        image: 'https://images.example.com/rdr2-wide.jpg',
      })
      assert.deepEqual(candidates, [
        {
          src: 'https://cdn.cloudflare.steamstatic.com/steam/apps/1174180/library_600x900.jpg',
          source: 'steam-portrait',
        },
        {
          src: 'https://images.example.com/rdr2-wide.jpg',
          source: 'metadata-image',
        },
        {
          src: 'https://cdn.cloudflare.steamstatic.com/steam/apps/1174180/header.jpg',
          source: 'steam-header',
        },
      ])
    })

    it('uses metadata image when no steamAppId exists', () => {
      const candidates = buildCardImageCandidates({
        steamAppId: null,
        image: 'https://images.example.com/epic-cover.jpg',
      })
      assert.deepEqual(candidates, [
        {
          src: 'https://images.example.com/epic-cover.jpg',
          source: 'metadata-image',
        },
      ])
    })

    it('returns empty candidates and computes deterministic initials fallback when no image exists', () => {
      const candidates = buildCardImageCandidates({ steamAppId: '0', image: '' })
      assert.deepEqual(candidates, [])
      const fb = getTitleFallbackStyle('Red Dead Redemption 2')
      assert.equal(fb.initials, 'RD')
      assert.ok(fb.bg.startsWith('#'))
    })
  })

  describe('badge priority & 2-badge cap', () => {
    it('selects discount + highest priority second badge (Lowest -> Top pick -> Tier)', () => {
      const all = selectDealBadges({
        cut: 75,
        isLowestEver: true,
        topPick: true,
        tier: 'AAA',
        isNewLow: true,
      })
      assert.equal(all.badges.length, 2)
      assert.deepEqual(all.badges.map((b) => b.type), ['discount', 'record'])
      assert.ok(all.tooltip.includes('Top pick'))
      assert.ok(all.tooltip.includes('Tier: AAA'))

      const topPickSecond = selectDealBadges({ cut: 50, topPick: true, tier: 'AA' })
      assert.deepEqual(topPickSecond.badges.map((b) => b.type), ['discount', 'top-pick'])

      const tierSecond = selectDealBadges({ cut: 40, tier: 'Indie' })
      assert.deepEqual(tierSecond.badges.map((b) => b.type), ['discount', 'tier'])
    })
  })

  describe('short time chip formatting', () => {
    it('omits "Ends in" prefix under 72h and formats short dates beyond 72h', () => {
      const now = Date.parse('2026-12-01T10:00:00Z')
      const in2d9h = new Date(now + (2 * 24 + 9) * 3600000).toISOString()
      const short = formatShortDealTime(in2d9h, now)
      assert.equal(short, '2d 9h left')
      assert.ok(!short.includes('Ends in'))

      const in5d = new Date(now + 5 * 24 * 3600000).toISOString()
      const later = formatShortDealTime(in5d, now)
      assert.ok(later && later.startsWith('Ends '))
    })
  })

  describe('DealCard real vs skeleton parity', () => {
    it('renders matching full-bleed structure for both real DealCard and loading skeleton', async () => {
      const { default: DealCard } = await viteServer.ssrLoadModule('/src/components/DealCard.jsx')

      const skelHtml = renderToString(React.createElement(DealCard, { loading: true }))
      assert.ok(skelHtml.includes('wr-fullbleed-card'))
      assert.ok(skelHtml.includes('wr-fullbleed-card--skeleton'))
      assert.ok(skelHtml.includes('wr-fullbleed-card__media'))
      assert.ok(skelHtml.includes('wr-fullbleed-card__shade'))
      assert.ok(skelHtml.includes('wr-fullbleed-card__bottom'))
      assert.ok(skelHtml.includes('deal-card__skel-title'))
      assert.ok(skelHtml.includes('deal-card__skel-meta'))
      assert.ok(skelHtml.includes('deal-card__skel-price'))
      assert.ok(skelHtml.includes('deal-card__skel-cta'))

      const realHtml = renderToString(
        React.createElement(DealCard, {
          deal: {
            itadId: 'itad-rdr2',
            title: 'Red Dead Redemption 2',
            steamAppId: '1174180',
            image: 'https://images.example.com/rdr2.jpg',
            price: 1055,
            regular: 3199,
            cut: 67,
            isLowestEver: true,
            topPick: true,
            tier: 'AAA',
            reviewPercent: 91,
            shop: { id: '61', name: 'Steam' },
            expiry: new Date(Date.now() + 36 * 3600000).toISOString(),
            directUrl: 'https://store.steampowered.com/app/1174180/',
          },
          getGameActions: () => ({
            owned: false,
            wishlisted: true,
            onToggleOwned: () => {},
            onToggleWishlist: () => {},
          }),
        })
      )

      assert.ok(realHtml.includes('wr-fullbleed-card'))
      assert.ok(realHtml.includes('wr-fullbleed-card__shade'))
      assert.ok(realHtml.includes('wr-fullbleed-card__top-left'))
      assert.ok(realHtml.includes('wr-fullbleed-card__top-right'))
      assert.ok(realHtml.includes('wr-fullbleed-card__bottom'))
      assert.ok(realHtml.includes('library_600x900.jpg'))
      assert.ok(realHtml.includes('-67%'))
      assert.ok(realHtml.includes('Lowest'))
      assert.ok(!realHtml.includes('wr-badge--top-pick'))
      assert.ok(realHtml.includes('wr-time-chip'))
      assert.ok(realHtml.includes('aria-pressed="true"'))
      assert.ok(realHtml.includes('Mark Red Dead Redemption 2 as owned'))
      assert.ok(realHtml.includes('Get deal'))
    })
  })
})
