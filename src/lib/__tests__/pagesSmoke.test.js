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
})
