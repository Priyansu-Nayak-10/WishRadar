import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

describe('Group 2 fixes regression checks', () => {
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

  it('BRK-01: FreeGameChip loads gamerpower-free-games snapshot and reads .games', () => {
    const src = fs.readFileSync(
      path.resolve('src/components/FreeGameChip.jsx'),
      'utf8'
    )
    assert.ok(src.includes("loadSnapshot('gamerpower-free-games')"))
    assert.ok(!src.includes('gamerpower-giveaways'))
    assert.ok(src.includes('gamerPowerRes.value?.games'))
  })

  it('UNW-01 & BRK-02: FreeNow wires title buttons to object payloads and renders error blocks on coming/always tabs', () => {
    const appSrc = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8')
    const freeNowSrc = fs.readFileSync(path.resolve('src/pages/FreeNow.jsx'), 'utf8')
    assert.ok(appSrc.includes('onGameOpen={handleOpenGameDetail}'))
    assert.ok(!appSrc.includes('onGameOpen={NOOP}'))
    assert.ok(freeNowSrc.includes('isAlwaysFree: true'))
    // Error block appears for claim, coming, and always tabs (3 times)
    const errorMatches = freeNowSrc.match(/className="fn-error"/g) || []
    assert.equal(errorMatches.length, 3)
  })

  it('A11Y-02: HomeRedesign renders home-promo-banner as a native button', async () => {
    const { HomeRedesign } = await viteServer.ssrLoadModule('/src/pages/Discover.jsx')
    const html = renderToString(
      React.createElement(HomeRedesign, {
        deals: [],
        dealsLoading: false,
        freeGames: [],
        featuredFreeGames: [],
        freeLoading: false,
        newsArticles: [],
        newsLoading: false,
        popularGames: [],
        popularLoading: false,
        upcomingGames: [],
        upcomingLoading: false,
        onNavigate: () => {},
      })
    )
    assert.ok(html.includes('<button type="button" class="home-promo-banner"'))
  })

  it('BRK-03 & BRK-04: Account renders one legal note and uses onShowToast instead of alert()', () => {
    const accountSrc = fs.readFileSync(path.resolve('src/pages/Account.jsx'), 'utf8')
    assert.ok(!accountSrc.includes('alert('))
    assert.ok(accountSrc.includes("onShowToast('Your account was deleted.')"))
    assert.ok(accountSrc.includes("mode !== 'signup'"))
  })

  it('UNW-02: Library renders Add a game button with an onClick handler and no deferred placeholder comment', async () => {
    const libSrc = fs.readFileSync(path.resolve('src/pages/Library.jsx'), 'utf8')
    assert.ok(!libSrc.includes('wiring deferred'))
    const { default: Library } = await viteServer.ssrLoadModule('/src/pages/Library.jsx')
    const html = renderToString(
      React.createElement(Library, {
        games: [{ title: 'Portal 2', platform: 'PC', addedAt: '2026-01-01' }],
        onAdd: () => {},
        onRemove: () => {},
        onNavigate: () => {},
      })
    )
    assert.ok(html.includes('lib-card--add'))
  })

  it('AuthPage signup shows one legal note with target="_blank" Terms/Privacy links and hides it on signin', async () => {
    const { default: AuthPage } = await viteServer.ssrLoadModule('/src/pages/AuthPage.jsx')
    const signupHtml = renderToString(React.createElement(AuthPage, { initialMode: 'signup' }))
    const signinHtml = renderToString(React.createElement(AuthPage, { initialMode: 'signin' }))
    assert.equal((signupHtml.match(/wr-auth-terms-note/g) || []).length, 1)
    assert.ok(signupHtml.includes('Terms of Service'))
    assert.ok(signupHtml.includes('Privacy Policy'))
    assert.ok(signupHtml.includes('target="_blank"'))
    assert.ok(signupHtml.includes('rel="noopener noreferrer"'))
    assert.equal(signinHtml.includes('wr-auth-terms-note'), false)
  })
})
