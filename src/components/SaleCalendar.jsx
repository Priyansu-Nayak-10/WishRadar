import React, { useMemo, useState } from 'react'
import { SALES_CALENDAR } from '../data/sales'
import { useNow } from '../lib/nowStore'
import {
  filterSalesByStore,
  getNextUpcomingSale,
  getVisibleSales,
} from '../lib/saleCalendar'
import NextSaleCard from './NextSaleCard'
import LiveSales from './LiveSales'
import SaleTimeline from './SaleTimeline'

const STORE_FILTERS = [
  { id: 'all', label: 'All stores' },
  { id: 'pc', label: 'PC' },
  { id: 'ps', label: 'PlayStation' },
  { id: 'xbox', label: 'Xbox' },
]

export default function SaleCalendar({ onBrowseDeals, headingAs = 'h2' }) {
  const HeadingTag = headingAs === 'h1' ? 'h1' : 'h2'
  const now = useNow()
  const [storeFilter, setStoreFilter] = useState('all')

  const filteredSales = useMemo(() => {
    const visible = getVisibleSales(SALES_CALENDAR, now)
    return filterSalesByStore(visible, storeFilter)
  }, [now, storeFilter])

  const liveSales = useMemo(
    () => filteredSales.filter((sale) => sale.isLive),
    [filteredSales]
  )

  const nextBigSale = useMemo(() => {
    return getNextUpcomingSale(filteredSales, now) || liveSales[0] || null
  }, [filteredSales, liveSales, now])

  return (
    <section
      id="sale-calendar"
      aria-labelledby="sale-calendar-heading"
      className="mb-8 space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="lr-section-heading__kicker">Storefront tracker</span>
          <HeadingTag
            id="sale-calendar-heading"
            className="mt-1 text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl"
          >
            Sale calendar
          </HeadingTag>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Track upcoming PC, PlayStation, and Xbox sales before buying at full price.
          </p>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          role="toolbar"
          aria-label="Filter sale calendar by store"
        >
          {STORE_FILTERS.map((chip) => {
            const isActive = storeFilter === chip.id
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setStoreFilter(chip.id)}
                className={`wr-chip ${isActive ? 'is-active' : ''} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]`}
              >
                {chip.label}
              </button>
            )
          })}
        </div>
      </div>

      {filteredSales.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-8 text-center">
          <p className="text-sm font-medium text-[var(--text-muted)]">
            No upcoming sales for this store yet.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <NextSaleCard sale={nextBigSale} />
          <LiveSales sales={liveSales} onBrowseDeals={onBrowseDeals} />
          <SaleTimeline sales={filteredSales} />
        </div>
      )}
    </section>
  )
}
