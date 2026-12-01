import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  computeSaleCountdown,
  evaluateSale,
  filterSalesByStore,
  formatBannerCountdown,
  formatDaysLeftLabel,
  formatSaleDateRange,
  getFeaturedHomeSale,
  getVisibleSales,
  groupSalesByMonth,
  hasLiveSale,
  toIstDayKey,
} from '../saleCalendar.js'
import { SALES_CALENDAR } from '../../data/sales.js'

describe('saleCalendar helpers', () => {
  const sampleSales = [
    {
      id: 'past-sale',
      name: 'Past Sale',
      stores: ['pc'],
      startDate: '2026-10-01',
      endDate: '2026-10-07',
      confirmed: true,
      theme: 'autumn',
      tip: 'Already over.',
    },
    {
      id: 'live-sale',
      name: 'Live Sale',
      stores: ['pc', 'ps'],
      startDate: '2026-11-25',
      endDate: '2026-12-02',
      confirmed: false,
      theme: 'autumn',
      tip: 'Running now.',
    },
    {
      id: 'single-day',
      name: 'Cyber Monday',
      stores: ['pc', 'ps', 'xbox'],
      startDate: '2026-11-30',
      endDate: '2026-11-30',
      confirmed: false,
      theme: 'cyber',
      tip: 'One day only.',
    },
    {
      id: 'soon-sale',
      name: 'Early December Sale',
      stores: ['xbox'],
      startDate: '2026-12-05',
      endDate: '2026-12-10',
      confirmed: true,
      theme: 'winter',
      tip: 'Starts within 7 days.',
    },
    {
      id: 'year-boundary',
      name: 'Winter Holiday Sale',
      stores: ['pc'],
      startDate: '2026-12-17',
      endDate: '2027-01-04',
      confirmed: false,
      theme: 'winter',
      tip: 'Spans New Year.',
    },
  ]

  it('converts timestamps to IST day keys accurately', () => {
    // 2026-11-29 20:00 UTC is 2026-11-30 01:30 IST
    const utcEvening = new Date('2026-11-29T20:00:00Z')
    assert.equal(toIstDayKey(utcEvening), '2026-11-30')
    assert.equal(toIstDayKey('2026-11-29'), '2026-11-29')
  })

  it('evaluates live, soon, upcoming, and ended states correctly', () => {
    const now = '2026-11-29'

    const ended = evaluateSale(sampleSales[0], now)
    assert.equal(ended.status, 'ended')
    assert.equal(ended.isEnded, true)

    const live = evaluateSale(sampleSales[1], now)
    assert.equal(live.status, 'live')
    assert.equal(live.isLive, true)
    assert.equal(live.daysLeft, 3)

    const soon = evaluateSale(sampleSales[3], now)
    assert.equal(soon.status, 'upcoming')
    assert.equal(soon.isSoon, true)
    assert.equal(soon.daysUntilStart, 6)

    const later = evaluateSale(sampleSales[4], now)
    assert.equal(later.status, 'upcoming')
    assert.equal(later.isSoon, false)
    assert.equal(later.daysUntilStart, 18)
  })

  it('handles single-day sales on start day and hides them the day after', () => {
    const singleDay = sampleSales[2]

    const onDay = evaluateSale(singleDay, '2026-11-30')
    assert.equal(onDay.status, 'live')
    assert.equal(onDay.daysLeft, 0)
    assert.equal(formatDaysLeftLabel(onDay.daysLeft), 'Ends today')

    const dayAfter = evaluateSale(singleDay, '2026-12-01')
    assert.equal(dayAfter.status, 'ended')
    assert.equal(dayAfter.isEnded, true)
    assert.equal(formatSaleDateRange(singleDay.startDate, singleDay.endDate), '30 Nov 2026')
  })

  it('handles sales spanning a year boundary (2026-12-17 to 2027-01-04)', () => {
    const boundary = sampleSales[4]

    const onDec30 = evaluateSale(boundary, '2026-12-30')
    assert.equal(onDec30.status, 'live')
    assert.equal(onDec30.daysLeft, 5) // Dec 31 (1), Jan 1 (2), Jan 2 (3), Jan 3 (4), Jan 4 (5)

    const onJan1 = evaluateSale(boundary, '2027-01-01')
    assert.equal(onJan1.status, 'live')
    assert.equal(onJan1.daysLeft, 3)

    const onJan5 = evaluateSale(boundary, '2027-01-05')
    assert.equal(onJan5.status, 'ended')

    assert.equal(
      formatSaleDateRange(boundary.startDate, boundary.endDate),
      '17 Dec 2026 – 4 Jan 2027'
    )
  })

  it('hides expired sales in getVisibleSales and sorts chronologically', () => {
    const visible = getVisibleSales(sampleSales, '2026-11-29')
    assert.deepEqual(
      visible.map((s) => s.id),
      ['live-sale', 'single-day', 'soon-sale', 'year-boundary']
    )
  })

  it('filters by store and groups by month', () => {
    const visible = getVisibleSales(sampleSales, '2026-11-29')
    const psOnly = filterSalesByStore(visible, 'ps')
    assert.deepEqual(
      psOnly.map((s) => s.id),
      ['live-sale', 'single-day']
    )

    const xboxOnly = filterSalesByStore(visible, 'xbox')
    assert.deepEqual(
      xboxOnly.map((s) => s.id),
      ['single-day', 'soon-sale']
    )

    const grouped = groupSalesByMonth(visible)
    assert.equal(grouped.length, 2)
    assert.equal(grouped[0].monthKey, '2026-11')
    assert.equal(grouped[0].sales.length, 2)
    assert.equal(grouped[1].monthKey, '2026-12')
    assert.equal(grouped[1].sales.length, 2)
  })

  it('picks live soonest-ending sale over other live or upcoming sales for the banner', () => {
    const overlappingLive = [
      {
        id: 'live-longer',
        name: 'Longer Live Sale',
        stores: ['pc'],
        startDate: '2026-11-20',
        endDate: '2026-12-05',
        confirmed: false,
        theme: 'autumn',
        tip: 'Ends later.',
      },
      {
        id: 'live-sooner',
        name: 'Sooner Ending Sale',
        stores: ['pc'],
        startDate: '2026-11-25',
        endDate: '2026-11-30',
        confirmed: false,
        theme: 'cyber',
        tip: 'Ends sooner.',
      },
      {
        id: 'upcoming-next',
        name: 'Next Upcoming',
        stores: ['ps'],
        startDate: '2026-12-02',
        endDate: '2026-12-10',
        confirmed: false,
        theme: 'winter',
        tip: 'Starts later.',
      },
    ]

    const featured = getFeaturedHomeSale(overlappingLive, '2026-11-29')
    assert.equal(featured.id, 'live-sooner')
    assert.equal(formatBannerCountdown(featured), '1 day left')
    assert.equal(hasLiveSale(overlappingLive, '2026-11-29'), true)

    const featuredWhenNoneLive = getFeaturedHomeSale(sampleSales, '2026-12-03')
    assert.equal(featuredWhenNoneLive.id, 'soon-sale')
    assert.equal(formatBannerCountdown(featuredWhenNoneLive), '2 days to go')
    assert.equal(hasLiveSale(sampleSales, '2026-12-03'), false)

    const noneLeft = getFeaturedHomeSale(sampleSales, '2027-02-01')
    assert.equal(noneLeft, null)
    assert.equal(hasLiveSale(sampleSales, '2027-02-01'), false)
  })

  it('validates all seeded entries in SALES_CALENDAR', () => {
    assert.ok(SALES_CALENDAR.length >= 11)
    for (const sale of SALES_CALENDAR) {
      const evaluated = evaluateSale(sale, '2026-01-01')
      assert.ok(evaluated, `Invalid sale entry: ${sale.id}`)
      assert.ok(Array.isArray(sale.stores) && sale.stores.length > 0)
      assert.ok(sale.tip && sale.tip.length > 10)
    }
  })

  it('computes live countdown with zero-days hidden, urgency < 24h, progress %, and rollover', () => {
    const sale = {
      id: 'cyber-monday',
      name: 'Cyber Monday',
      startDate: '2026-11-30',
      endDate: '2026-12-01',
    }
    const nextSale = {
      id: 'winter-sale',
      name: 'Winter Sale',
      startDate: '2026-12-17',
      endDate: '2027-01-04',
    }

    // At 2026-12-01 18:47:00 IST -> ~5h 12m 59s left (0 days, urgent!)
    const nowUrgent = Date.parse('2026-12-01T18:47:00+05:30')
    const cdUrgent = computeSaleCountdown(sale, nowUrgent)
    assert.equal(cdUrgent.isLive, true)
    assert.equal(cdUrgent.label, 'Ends in')
    assert.equal(cdUrgent.showDays, false)
    assert.equal(cdUrgent.days, 0)
    assert.equal(cdUrgent.hours, 5)
    assert.equal(cdUrgent.minutes, 12)
    assert.equal(cdUrgent.isUrgent, true)
    assert.ok(cdUrgent.progressPercent > 80 && cdUrgent.progressPercent < 100)
    assert.equal(cdUrgent.srLabel, 'Ends in 5 hours 12 minutes')

    // Multi-day upcoming sale -> showDays true, not urgent
    const nowBefore = Date.parse('2026-11-28T12:00:00+05:30')
    const cdUpcoming = computeSaleCountdown(sale, nowBefore)
    assert.equal(cdUpcoming.isUpcoming, true)
    assert.equal(cdUpcoming.label, 'Starts in')
    assert.equal(cdUpcoming.showDays, true)
    assert.equal(cdUpcoming.days, 1)
    assert.equal(cdUpcoming.isUrgent, false)
    assert.equal(cdUpcoming.progressPercent, 0)

    // Rollover after end of 2026-12-01 IST -> getFeaturedHomeSale picks nextSale
    const afterMidnightIst = Date.parse('2026-12-02T00:00:01+05:30')
    const cdEnded = computeSaleCountdown(sale, afterMidnightIst)
    assert.equal(cdEnded.isEnded, true)
    const rolled = getFeaturedHomeSale([sale, nextSale], afterMidnightIst)
    assert.equal(rolled.id, 'winter-sale')
  })
})
