import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

describe('GameDetailModal & PriceHistorySection async/history/modal logic', () => {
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

  it('PriceHistorySection renders loading, error with retry button, unmatched, and chart states', async () => {
    const { default: PriceHistorySection } = await viteServer.ssrLoadModule(
      '/src/components/PriceHistorySection.jsx'
    )

    const loadingHtml = renderToString(React.createElement(PriceHistorySection, { loading: true }))
    assert.ok(loadingHtml.includes('aria-busy="true"'))
    assert.ok(loadingHtml.includes('Loading price history'))

    const errorHtml = renderToString(
      React.createElement(PriceHistorySection, {
        loading: false,
        error: "Couldn't load price history right now.",
        onRetry: () => {},
      })
    )
    assert.ok(errorHtml.includes('Price history unavailable right now'))
    assert.ok(errorHtml.includes('Retry'))

    const unmatchedHtml = renderToString(
      React.createElement(PriceHistorySection, {
        loading: false,
        unmatched: true,
      })
    )
    assert.ok(unmatchedHtml.includes('Price history unavailable — no store match found.'))

    const chartHtml = renderToString(
      React.createElement(PriceHistorySection, {
        loading: false,
        currentPrice: 499,
        history: {
          historyLow: { price: 499, store: 'Steam', date: '2026-12-01' },
          points: [
            { date: '2026-10-01', price: 999, store: 'Steam' },
            { date: '2026-12-01', price: 499, store: 'Steam' },
          ],
        },
      })
    )
    assert.ok(chartHtml.includes('<svg'))
    assert.ok(chartHtml.includes('Good price now'))
  })

  it('GameDetailModal renders cleanly when game is provided and returns empty when null', async () => {
    const { default: GameDetailModal } = await viteServer.ssrLoadModule(
      '/src/components/GameDetailModal.jsx'
    )

    const nullHtml = renderToString(
      React.createElement(GameDetailModal, { game: null, onClose: () => {} })
    )
    assert.equal(nullHtml, '')

    const gameHtml = renderToString(
      React.createElement(GameDetailModal, {
        game: {
          id: '1',
          itadId: '018d937f-781e-716d-acee-7650541ad533',
          title: 'RESIDENT EVIL 2 (2019)',
          stores: [
            { store: 'Steam', storeId: 61, price: 499, regular: 2497, cut: 80, url: 'https://store.steampowered.com/app/883710' },
          ],
        },
        onClose: () => {},
      })
    )
    assert.ok(gameHtml.includes('RESIDENT EVIL 2 (2019)'))
    assert.ok(gameHtml.includes('PRICE HISTORY'))
  })
})
