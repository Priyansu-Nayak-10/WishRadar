import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'
import {
  FREE_PAGE_SIZE,
  paginateFreeItems,
  computeAlwaysFreeGenres,
  filterAndSortAlwaysFree,
  parseFreePageParams,
  serializeFreePageParams,
} from '../freeGames.js'

describe('FreeNow page redesign (pagination, filters, cards, headings)', () => {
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

  describe('pagination math (15 per page)', () => {
    it('paginates 416 items into 28 pages with 11 items on page 28', () => {
      const items = Array.from({ length: 416 }, (_, i) => ({ id: i + 1 }))
      const page1 = paginateFreeItems(items, 1, FREE_PAGE_SIZE)
      assert.equal(page1.totalPages, 28)
      assert.equal(page1.items.length, 15)
      assert.equal(page1.currentPage, 1)

      const page28 = paginateFreeItems(items, 28, FREE_PAGE_SIZE)
      assert.equal(page28.currentPage, 28)
      assert.equal(page28.items.length, 11)
      assert.equal(page28.items[0].id, 406)
      assert.equal(page28.items[10].id, 416)

      // Out-of-bounds page clamps to totalPages
      const clamped = paginateFreeItems(items, 999, FREE_PAGE_SIZE)
      assert.equal(clamped.currentPage, 28)
    })
  })

  describe('per-section URL params', () => {
    it('parses and serializes independent section pages and Always Free filters', () => {
      const parsed = parseFreePageParams(
        '?tab=always&alwaysPage=12&dlcPage=3&q=shooter&genre=Shooter&platform=pc&alwaysSort=az'
      )
      assert.equal(parsed.tab, 'always')
      assert.equal(parsed.alwaysPage, 12)
      assert.equal(parsed.dlcPage, 3)
      assert.equal(parsed.gamesPage, 1)
      assert.equal(parsed.alwaysSearch, 'shooter')
      assert.equal(parsed.alwaysGenre, 'Shooter')
      assert.equal(parsed.alwaysPlatform, 'pc')
      assert.equal(parsed.alwaysSort, 'az')

      const qs = serializeFreePageParams(parsed)
      assert.ok(qs.includes('tab=always'))
      assert.ok(qs.includes('alwaysPage=12'))
      assert.ok(qs.includes('dlcPage=3'))
      assert.ok(!qs.includes('gamesPage='))
      assert.ok(qs.includes('q=shooter'))
      assert.ok(qs.includes('genre=Shooter'))
      assert.ok(qs.includes('platform=pc'))
      assert.ok(qs.includes('alwaysSort=az'))
    })

    it('returns empty query string for defaults', () => {
      const defaults = parseFreePageParams('')
      assert.equal(serializeFreePageParams(defaults), '')
    })
  })

  describe('Always Free genre counts and filtering/sorting', () => {
    const sample = [
      { id: 10, title: 'Apex Legends', genre: 'Shooter', platform: 'PC (Windows)' },
      { id: 25, title: 'Valorant', genre: 'Shooter', platform: 'PC (Windows)' },
      { id: 5, title: 'Browser Quest', genre: 'MMORPG', platform: 'Web Browser' },
      { id: 30, title: 'Cross Play Arena', genre: 'MOBA', platform: 'PC (Windows), Web Browser' },
    ]

    it('computes genre options with exact counts', () => {
      const genres = computeAlwaysFreeGenres(sample)
      assert.deepEqual(genres[0], { value: 'all', label: 'All genres', count: 4 })
      const shooter = genres.find((g) => g.value === 'Shooter')
      assert.deepEqual(shooter, { value: 'Shooter', label: 'Shooter', count: 2 })
    })

    it('filters by search, genre, platform and sorts Newest / A-Z / Z-A', () => {
      const browserOnly = filterAndSortAlwaysFree(sample, { platform: 'browser' })
      assert.deepEqual(browserOnly.map((g) => g.title), ['Cross Play Arena', 'Browser Quest'])

      const searchShooter = filterAndSortAlwaysFree(sample, { search: 'val', genre: 'Shooter' })
      assert.deepEqual(searchShooter.map((g) => g.title), ['Valorant'])

      const az = filterAndSortAlwaysFree(sample, { sort: 'az' })
      assert.deepEqual(az.map((g) => g.title), ['Apex Legends', 'Browser Quest', 'Cross Play Arena', 'Valorant'])

      const za = filterAndSortAlwaysFree(sample, { sort: 'za' })
      assert.deepEqual(za.map((g) => g.title), ['Valorant', 'Cross Play Arena', 'Browser Quest', 'Apex Legends'])
    })
  })

  describe('SSR rendering: Pagination (first/last/goto), Coming Next badge, FreeNow headings & skeleton parity', () => {
    it('renders First/Last/Go-to-page controls when totalPages > 7', async () => {
      const { default: Pagination } = await viteServer.ssrLoadModule('/src/components/Pagination.jsx')
      const html = renderToString(
        React.createElement(Pagination, {
          currentPage: 5,
          totalPages: 42,
          onPageChange: () => {},
          showFirstLast: true,
          showGoTo: true,
        })
      )
      assert.ok(html.includes('First'))
      assert.ok(html.includes('Last'))
      assert.ok(html.includes('42'))
      assert.ok(html.includes('deals-pager__goto-input'))
    })

    it('omits First and Last buttons on FreeNow pagination while keeping Prev, 1, 2, ..., last page, Next', async () => {
      const { default: Pagination } = await viteServer.ssrLoadModule('/src/components/Pagination.jsx')
      const html = renderToString(
        React.createElement(Pagination, {
          currentPage: 1,
          totalPages: 42,
          onPageChange: () => {},
          showGoTo: true,
        })
      )
      assert.ok(!html.includes('deals-pager__btn--first'))
      assert.ok(!html.includes('deals-pager__btn--last'))
      assert.ok(html.includes('Prev'))
      assert.ok(html.includes('Page 1'))
      assert.ok(html.includes('Page 2'))
      assert.ok(html.includes('…'))
      assert.ok(html.includes('Page 42'))
      assert.ok(html.includes('Next'))
    })

    it('formats Coming Next start badge and handles TBA', async () => {
      const { formatComingStartBadge } = await viteServer.ssrLoadModule('/src/lib/freeNowHelpers.js')
      assert.equal(formatComingStartBadge(null), 'TBA')
      assert.equal(formatComingStartBadge('invalid-date'), 'TBA')
      const dec = formatComingStartBadge('2026-12-03T16:00:00.000Z')
      assert.ok(dec.includes('3') && dec.includes('Dec'))
    })

    it('renders FreeNow with 15 FullBleedCard skeletons, no Show more button, and non-repetitive Coming Next heading', async () => {
      const { default: FreeNow } = await viteServer.ssrLoadModule('/src/pages/FreeNow.jsx')

      const claimHtml = renderToString(React.createElement(FreeNow, { activeTab: 'claim' }))
      assert.ok(claimHtml.includes('wr-fullbleed-card--skeleton'))
      assert.ok(!claimHtml.includes('Show more'))

      const comingHtml = renderToString(React.createElement(FreeNow, { activeTab: 'coming' }))
      assert.ok(comingHtml.includes('Epic schedule'))
      assert.ok(comingHtml.includes('Free Games'))
      assert.ok(comingHtml.includes('Coming Next'))
      assert.ok(!comingHtml.includes('Coming Soon'))
    })
  })
})
