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

  it('renders LandingPage, AuthPage, and RadarArt without throwing or logging console.error', async () => {
    const errors = []
    console.error = (...args) => {
      errors.push(args.map(String).join(' '))
    }

    const { default: RadarArt } = await viteServer.ssrLoadModule('/src/components/RadarArt.jsx')
    const { default: LandingPage } = await viteServer.ssrLoadModule('/src/pages/LandingPage.jsx')
    const { default: AuthPage } = await viteServer.ssrLoadModule('/src/pages/AuthPage.jsx')

    const radarHtml = renderToString(React.createElement(RadarArt, {}))
    assert.ok(radarHtml.includes('wr-radar-container'))
    assert.ok(radarHtml.includes('free game ending soon'))
    assert.ok(radarHtml.includes('Telegram alert sent'))

    const landingHtml = renderToString(
      React.createElement(LandingPage, {
        onSignIn: () => {},
        onSignUp: () => {},
      })
    )
    assert.ok(landingHtml.includes('Your wishlist, watched'))
    assert.ok(landingHtml.includes('around the clock.'))
    assert.ok(landingHtml.includes('Free Now Radar'))
    assert.ok(landingHtml.includes('Instant Telegram Alerts'))

    const authSignInHtml = renderToString(
      React.createElement(AuthPage, {
        initialMode: 'signin',
      })
    )
    assert.ok(authSignInHtml.includes('Welcome back'))
    assert.ok(authSignInHtml.includes('Continue with Google'))
    assert.ok(authSignInHtml.includes('Facebook sign-in (coming soon)'))
    assert.ok(authSignInHtml.includes('Forgot password?'))

    const authSignUpHtml = renderToString(
      React.createElement(AuthPage, {
        initialMode: 'signup',
      })
    )
    assert.ok(authSignUpHtml.includes('Create your account'))
    assert.ok(authSignUpHtml.includes('Name / Gamertag'))

    const { default: AuthLeftPanel } = await viteServer.ssrLoadModule('/src/components/AuthLeftPanel.jsx')
    const leftPanelHtml = renderToString(React.createElement(AuthLeftPanel, {}))
    assert.ok(leftPanelHtml.includes("Free games don&#x27;t wait. Neither should you."))
    assert.ok(leftPanelHtml.includes('Free-game radar:'))
    assert.ok(leftPanelHtml.includes('Lowest-price alerts:'))
    assert.ok(leftPanelHtml.includes('Telegram alerts:'))
    assert.ok(leftPanelHtml.includes('Price drop −75%'))
    assert.ok(leftPanelHtml.includes('Telegram alert sent'))

    assert.deepEqual(errors, [])
  })
})
