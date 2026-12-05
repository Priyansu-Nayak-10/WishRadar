import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

describe('Home full-bleed cards (Popular Games & Upcoming Releases)', () => {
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

  it('formats release chips including current year, future year, Free soon, and TBA', async () => {
    const { formatReleaseChip } = await viteServer.ssrLoadModule('/src/components/ComingSoonSection.jsx')

    assert.deepEqual(formatReleaseChip({ type: 'giveaway' }, 2026), {
      kind: 'free',
      label: 'Free soon',
      title: 'Free giveaway starting soon',
      ariaLabel: 'Free giveaway starting soon',
      showCalendar: false,
    })

    const futureGiveaway = formatReleaseChip(
      { type: 'giveaway', startDate: '2026-12-10T16:00:00.000Z' },
      2026,
      Date.parse('2026-12-05T05:00:00.000Z')
    )
    assert.equal(futureGiveaway.kind, 'free')
    assert.equal(futureGiveaway.showCalendar, false)
    assert.ok(futureGiveaway.label.startsWith('Starts ') && futureGiveaway.label.includes('10') && futureGiveaway.label.includes('Dec'))
    assert.ok(futureGiveaway.title.startsWith('Free giveaway starts '))

    const dec3 = formatReleaseChip({ type: 'release', released: '2026-12-03' }, 2026)
    assert.equal(dec3.kind, 'release')
    assert.equal(dec3.showCalendar, true)
    assert.ok(dec3.label.includes('3') && dec3.label.includes('Dec'))
    assert.ok(dec3.title.startsWith('Releases '))
    assert.ok(dec3.ariaLabel.startsWith('Releases '))

    const future = formatReleaseChip({ type: 'release', released: '2027-03-15' }, 2026)
    assert.equal(future.kind, 'release')
    assert.ok(future.label.includes('2027'))

    assert.deepEqual(formatReleaseChip({ type: 'release', released: null }, 2026), {
      kind: 'tba',
      label: 'TBA',
      title: 'Release date TBA',
      ariaLabel: 'Release date TBA',
      showCalendar: false,
    })

    assert.deepEqual(formatReleaseChip({ type: 'release', released: '2026-12-10', tba: true }, 2026), {
      kind: 'tba',
      label: 'TBA',
      title: 'Release date TBA',
      ariaLabel: 'Release date TBA',
      showCalendar: false,
    })
  })

  it('renders Coming Next heading without repetitive Coming Soon/Upcoming wording', async () => {
    const { default: ComingSoonSection } = await viteServer.ssrLoadModule('/src/components/ComingSoonSection.jsx')
    const html = renderToString(React.createElement(ComingSoonSection, {}))
    assert.ok(html.includes('On the radar'))
    assert.ok(html.includes('Coming <em>Next</em>'))
    assert.ok(html.includes('Launches &amp; giveaways ahead'))
    assert.ok(!html.includes('Coming <em>Soon</em>'))
    // Skeletons on initial mount use FullBleedCard
    assert.ok(html.includes('wr-fullbleed-card--skeleton'))
    assert.ok(html.includes('coming-game-card__skel-title'))
  })

  it('renders PopularGamesSection with Trending/Popular Games heading and matching FullBleedCard structure', async () => {
    const { default: PopularGamesSection } = await viteServer.ssrLoadModule('/src/components/PopularGamesSection.jsx')
    const html = renderToString(React.createElement(PopularGamesSection, {}))
    assert.ok(html.includes('Trending'))
    assert.ok(html.includes('Popular <em>Games</em>'))
  })
})
