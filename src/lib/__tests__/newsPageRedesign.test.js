import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'
import {
  selectNewsBuckets,
  formatNewsRelativeTime,
  NEWS_TOTAL_COUNT,
} from '../newsHelpers.js'

describe('News page redesign (16 stories, no Load more, FullBleedCard)', () => {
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

  describe('selectNewsBuckets', () => {
    it('selects exactly 1 featured + 3 trending + 12 latest (16 total) from 50 stories without duplicates', () => {
      const fifty = Array.from({ length: 50 }, (_, i) => ({
        id: `story-${i}`,
        title: `Headline ${i}`,
        link: `https://example.com/${i}`,
        source: 'PC Gamer',
        publishedAt: new Date(Date.now() - i * 3600000).toISOString(),
      }))

      // Inject a duplicate of story-0 in position 4
      const withDup = [fifty[0], fifty[1], fifty[2], fifty[3], fifty[0], ...fifty.slice(4)]
      const result = selectNewsBuckets(withDup)

      assert.equal(result.featured.id, 'story-0')
      assert.equal(result.trending.length, 3)
      assert.equal(result.latest.length, 12)
      assert.equal(result.total, NEWS_TOTAL_COUNT)

      const allIds = [
        result.featured.id,
        ...result.trending.map((a) => a.id),
        ...result.latest.map((a) => a.id),
      ]
      assert.equal(new Set(allIds).size, 16)
      assert.ok(!result.latest.some((a) => a.id === 'story-0'))
    })

    it('handles fewer than 16 stories gracefully', () => {
      const two = [
        { id: 'a', title: 'A', link: 'https://a' },
        { id: 'b', title: 'B', link: 'https://b' },
      ]
      const res = selectNewsBuckets(two)
      assert.equal(res.featured.id, 'a')
      assert.equal(res.trending.length, 1)
      assert.equal(res.latest.length, 0)
      assert.equal(res.total, 2)

      const empty = selectNewsBuckets([])
      assert.equal(empty.featured, null)
      assert.equal(empty.total, 0)
    })
  })

  describe('formatNewsRelativeTime', () => {
    it('formats minutes, hours, Yesterday, and short dates', () => {
      const now = Date.parse('2026-12-01T12:00:00Z')
      assert.equal(formatNewsRelativeTime(new Date(now - 2 * 3600000).toISOString(), now), '2h ago')
      assert.equal(formatNewsRelativeTime(new Date(now - 26 * 3600000).toISOString(), now), 'Yesterday')
      const older = formatNewsRelativeTime('2026-11-20T12:00:00Z', now)
      assert.ok(older.includes('20') && older.includes('Nov'))
    })
  })

  describe('News SSR skeleton & no Load more', () => {
    it('renders News without any Load more button', async () => {
      const { default: News } = await viteServer.ssrLoadModule('/src/pages/News.jsx')
      const html = renderToString(React.createElement(News, {}))

      assert.ok(html.includes('news-skeleton-layout'))
      assert.ok(!html.includes('Load more'))
      assert.ok(!html.includes('news-load-more'))
    })
  })
})
