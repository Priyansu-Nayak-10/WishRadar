import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

describe('Pages first-render SSR smoke tests (Discover, Wishlist, FreeNow, Deals, App)', () => {
  let viteServer
  const origError = console.error

  before(async () => {
    viteServer = await createServer({
      server: { middlewareMode: true },
      appType: 'custom',
      logLevel: 'silent',
    })
  })

  after(async () => {
    console.error = origError
    if (viteServer) await viteServer.close()
  })

  it('renders Discover (Home), Wishlist (3 games), FreeNow, Deals, and App without throwing or logging console.error', async () => {
    const errors = []
    console.error = (...args) => {
      errors.push(args.map(String).join(' '))
    }

    const { default: Discover } = await viteServer.ssrLoadModule('/src/pages/Discover.jsx')
    const { default: Wishlist } = await viteServer.ssrLoadModule('/src/pages/Wishlist.jsx')
    const { default: FreeNow } = await viteServer.ssrLoadModule('/src/pages/FreeNow.jsx')
    const { default: Deals } = await viteServer.ssrLoadModule('/src/pages/Deals.jsx')
    const { default: App } = await viteServer.ssrLoadModule('/src/App.jsx')

    const actions = () => ({
      owned: false,
      wishlisted: false,
      onToggleOwned: () => {},
      onToggleWishlist: () => {},
    })

    const homeHtml = renderToString(
      React.createElement(Discover, {
        library: [],
        wishlist: [],
        getGameActions: actions,
        onNavigate: () => {},
      })
    )
    assert.ok(homeHtml.length > 0)

    const wishlistHtml = renderToString(
      React.createElement(Wishlist, {
        games: [
          { title: 'Hades', platform: 'PC' },
          { title: 'Elden Ring', platform: 'PC / Steam' },
          { title: 'Cyberpunk 2077', platform: 'PC' },
        ],
        setGames: () => {},
        ownedGames: [],
        freeGames: [],
        onNavigate: () => {},
      })
    )
    assert.ok(wishlistHtml.includes('Hades'))
    assert.ok(wishlistHtml.includes('Elden Ring'))

    const freeHtml = renderToString(
      React.createElement(FreeNow, {
        library: [],
        getGameActions: actions,
        onAvailabilityChange: () => {},
        onNavigate: () => {},
      })
    )
    assert.ok(freeHtml.length > 0)

    const dealsHtml = renderToString(
      React.createElement(Deals, { getGameActions: actions })
    )
    assert.ok(dealsHtml.length > 0)

    const appHtml = renderToString(React.createElement(App, {}))
    assert.ok(appHtml.length > 0)

    assert.deepEqual(errors, [])
  })

  it('renders NewsTopicTile typography-only variants without any topic icons', async () => {
    const { default: NewsTopicTile } = await viteServer.ssrLoadModule('/src/components/NewsTopicTile.jsx')

    const heroHtml = renderToString(
      React.createElement(NewsTopicTile, {
        topic: 'updates-patches',
        variant: 'hero',
        source: 'PC Gamer',
      })
    )
    assert.ok(heroHtml.includes('PC Gamer'))
    assert.ok(heroHtml.includes('Updates'))
    assert.ok(!heroHtml.includes('TopicGlyph'))
    assert.ok(!heroHtml.includes('icon-wrap'))

    const thumbHtml = renderToString(
      React.createElement(NewsTopicTile, {
        topic: 'reviews',
        variant: 'thumb',
        source: 'Nintendo Everything',
      })
    )
    assert.ok(thumbHtml.includes('NE'))
    assert.ok(!thumbHtml.includes('Nintendo Everything')) // Monogram only
    assert.ok(!thumbHtml.includes('star'))

    const cardHtml = renderToString(
      React.createElement(NewsTopicTile, {
        topic: 'esports',
        variant: 'card',
        source: 'Rock Paper Shotgun',
      })
    )
    assert.ok(cardHtml.includes('Rock Paper Shotgun'))
    assert.ok(!cardHtml.includes('trophy'))
    assert.ok(!cardHtml.includes('wrench'))
    assert.ok(!cardHtml.includes('calendar'))
    assert.ok(!cardHtml.includes('megaphone'))
  })
})
