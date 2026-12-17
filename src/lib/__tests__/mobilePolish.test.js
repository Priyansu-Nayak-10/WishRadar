import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

describe('Mobile polish checks (Account, Cards, FilterSheet, Type Scale)', () => {
  it('MobileFilterSheet renders accessible dialog with Reset & Apply when open and nothing when closed', async () => {
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
    try {
      const { default: MobileFilterSheet, MobileFilterBar } = await vite.ssrLoadModule(
        '/src/components/MobileFilterSheet.jsx'
      )

      const closedHtml = renderToString(
        React.createElement(MobileFilterSheet, {
          open: false,
          onClose: () => {},
          onReset: () => {},
          resultCountLabel: 'Show 12 deals',
        })
      )
      assert.equal(closedHtml, '')

      const openHtml = renderToString(
        React.createElement(
          MobileFilterSheet,
          {
            open: true,
            onClose: () => {},
            onReset: () => {},
            resultCountLabel: 'Show 12 deals',
            title: 'Filter & Sort Deals',
          },
          React.createElement('div', null, 'Filter body')
        )
      )
      assert.ok(openHtml.includes('role="dialog"'))
      assert.ok(openHtml.includes('aria-modal="true"'))
      assert.ok(openHtml.includes('Filter &amp; Sort Deals') || openHtml.includes('Filter & Sort Deals'))
      assert.ok(openHtml.includes('Reset'))
      assert.ok(openHtml.includes('Show 12 deals'))

      const barHtml = renderToString(
        React.createElement(MobileFilterBar, {
          activeKey: 'steam',
          filterCount: 2,
          onOpenFilters: () => {},
          chips: React.createElement('button', { type: 'button', className: 'dl-ch is-active' }, 'Steam'),
        })
      )
      assert.ok(barHtml.includes('wr-mfilter-bar'))
      assert.ok(barHtml.includes('Filters'))
      assert.ok(barHtml.includes('2 active filters'))
    } finally {
      await vite.close()
    }
  })

  it('Account mobile CSS unsticks sidebar at <= 960px and orders mobile signout before Danger Zone', () => {
    const css = fs.readFileSync(path.resolve('src/styles/accountPage.css'), 'utf8')
    const jsx = fs.readFileSync(path.resolve('src/pages/Account.jsx'), 'utf8')
    assert.ok(css.includes('position: static;'))
    assert.ok(css.includes('.account-mobile-signout-wrap'))
    const mobileSignOutIdx = jsx.indexOf('account-mobile-signout-wrap')
    const dangerIdx = jsx.indexOf('account-card--danger')
    assert.ok(mobileSignOutIdx > 0 && dangerIdx > mobileSignOutIdx)
  })

  it('Free cards use a single FREE badge and Wishlist No-deal uses compact status chip instead of disabled CTA', () => {
    const wishlistJsx = fs.readFileSync(path.resolve('src/pages/Wishlist.jsx'), 'utf8')
    const freeNowJsx = fs.readFileSync(path.resolve('src/pages/FreeNow.jsx'), 'utf8')
    assert.equal(wishlistJsx.includes('>-100%<'), false)
    assert.equal(freeNowJsx.includes('>-100%<'), false)
    assert.ok(wishlistJsx.includes('wl-fullbleed__alert-status'))
    assert.equal(wishlistJsx.includes('wr-cta--disabled'), false)
  })

  it('Card system enforces 2-line title clamp and narrow-card single badge rule', () => {
    const cardCss = fs.readFileSync(path.resolve('src/styles/cardSystem.css'), 'utf8')
    assert.ok(cardCss.includes('-webkit-line-clamp:2') || cardCss.includes('-webkit-line-clamp: 2'))
    assert.ok(cardCss.includes('.wr-fullbleed-card__top-left .wr-badge:not(:first-child)'))
  })
})
