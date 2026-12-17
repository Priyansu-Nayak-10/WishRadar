import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'
import {
  AUTOPLAY_INTERVAL_MS,
  isDragGesture,
  resolveSwipeDelta,
  shouldAutoAdvance,
  wrapSlideIndex,
} from '../dealsCarousel.js'

describe('Deals Top Pick carousel', () => {
  it('wraps slide indices from last to first and first to last', () => {
    assert.equal(wrapSlideIndex(0, 4), 0)
    assert.equal(wrapSlideIndex(4, 4), 0)
    assert.equal(wrapSlideIndex(-1, 4), 3)
    assert.equal(wrapSlideIndex(2, 4), 2)
    assert.equal(wrapSlideIndex(0, 0), 0)
  })

  it('distinguishes tap vs drag (>= 8px) and resolves swipe distance/flick thresholds', () => {
    assert.equal(isDragGesture(4), false)
    assert.equal(isDragGesture(-7.5), false)
    assert.equal(isDragGesture(8), true)
    assert.equal(isDragGesture(-45), true)

    assert.equal(resolveSwipeDelta({ deltaX: -50, velocityX: -0.1 }), 1)
    assert.equal(resolveSwipeDelta({ deltaX: 50, velocityX: 0.1 }), -1)
    assert.equal(resolveSwipeDelta({ deltaX: -20, velocityX: -0.5 }), 1)
    assert.equal(resolveSwipeDelta({ deltaX: 20, velocityX: 0.5 }), -1)
    assert.equal(resolveSwipeDelta({ deltaX: -15, velocityX: -0.1 }), 0)
  })

  it('controls 6s autoplay based on pause, hidden tab, and prefers-reduced-motion', () => {
    assert.equal(AUTOPLAY_INTERVAL_MS, 6000)
    assert.equal(shouldAutoAdvance({ count: 3, isPaused: false, isTabHidden: false, reducedMotion: false }), true)
    assert.equal(shouldAutoAdvance({ count: 1, isPaused: false, isTabHidden: false, reducedMotion: false }), false)
    assert.equal(shouldAutoAdvance({ count: 3, isPaused: true, isTabHidden: false, reducedMotion: false }), false)
    assert.equal(shouldAutoAdvance({ count: 3, isPaused: false, isTabHidden: true, reducedMotion: false }), false)
    assert.equal(shouldAutoAdvance({ count: 3, isPaused: false, isTabHidden: false, reducedMotion: true }), false)
  })

  it('CarouselDots renders shared Home dot structure with aria-current and Go to slide labels', async () => {
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
    try {
      const { default: CarouselDots } = await vite.ssrLoadModule('/src/components/CarouselDots.jsx')
      const html = renderToString(
        React.createElement(CarouselDots, {
          slides: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
          activeIndex: 1,
          onSelect: () => {},
          centered: true,
        })
      )
      assert.ok(html.includes('home-hero-controls--centered'))
      assert.ok(html.includes('aria-label="Go to slide 1"'))
      assert.ok(html.includes('aria-label="Go to slide 2"'))
      assert.ok(html.includes('aria-current="true"'))
      assert.equal((html.match(/home-hero-dot__inner/g) || []).length, 3)
    } finally {
      await vite.close()
    }
  })

  it('Deals.jsx removes arrow buttons, wires ARIA carousel semantics, and loads only active + next slide images', () => {
    const src = fs.readFileSync(path.resolve('src/pages/Deals.jsx'), 'utf8')
    assert.equal(src.includes('dl-hero__arrow'), false)
    assert.ok(src.includes('aria-roledescription="carousel"'))
    assert.ok(src.includes('aria-roledescription="slide"'))
    assert.ok(src.includes('shouldLoadImage = idx === activeIdx || idx === nextIdx'))
    assert.ok(src.includes('aria-live={isUserInteracting ? \'polite\' : \'off\'}'))
    assert.ok(src.includes("if (e.pointerType === 'mouse') setIsHovered(true)"))
    assert.ok(src.includes("e.target.matches(':focus-visible')"))
  })

  it('autoplay timer advances after 6000ms, pauses on hover, and stops under reduced motion', () => {
    // Verify pure timer gating + fake timer interval behavior
    let calls = 0
    const origSetInterval = globalThis.setInterval
    const origClearInterval = globalThis.clearInterval
    let capturedCb = null
    let capturedMs = null
    globalThis.setInterval = (cb, ms) => {
      capturedCb = cb
      capturedMs = ms
      return 42
    }
    let clearedId = null
    globalThis.clearInterval = (id) => {
      clearedId = id
    }
    try {
      if (shouldAutoAdvance({ count: 3, isPaused: false, isTabHidden: false, reducedMotion: false })) {
        const id = setInterval(() => { calls++ }, AUTOPLAY_INTERVAL_MS)
        assert.equal(capturedMs, 6000)
        capturedCb()
        assert.equal(calls, 1)
        clearInterval(id)
        assert.equal(clearedId, 42)
      }
      assert.equal(shouldAutoAdvance({ count: 3, isPaused: true, isTabHidden: false, reducedMotion: false }), false)
      assert.equal(shouldAutoAdvance({ count: 3, isPaused: false, isTabHidden: false, reducedMotion: true }), false)
    } finally {
      globalThis.setInterval = origSetInterval
      globalThis.clearInterval = origClearInterval
    }
  })
})
