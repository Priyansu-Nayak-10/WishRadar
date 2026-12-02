import React from 'react'
import { formatDaysLeftLabel, formatSaleDateRange } from '../lib/saleCalendar'
import PlatformIcons from './PlatformIcons'

export default function LiveSales({ sales, onBrowseDeals }) {
  if (!Array.isArray(sales) || sales.length === 0) return null

  return (
    <div className="space-y-3" aria-label="Sales live now">
      <div className="flex items-center gap-2">
        <span
          className="inline-block h-2 w-2 rounded-full bg-[var(--success)] motion-safe:animate-pulse motion-reduce:animate-none"
          aria-hidden="true"
        />
        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Live now
        </h3>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sales.map((sale) => (
          <article
            key={sale.id}
            className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors motion-reduce:transition-none hover:border-[var(--border-strong)]"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-md bg-[var(--badge-discount-bg)] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[var(--badge-discount-text)]">
                  Live now
                </span>
                <PlatformIcons platforms={sale.stores} size={14} />
              </div>

              <div>
                <h4 className="text-base font-bold text-[var(--text)]">{sale.name}</h4>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {formatSaleDateRange(sale.startDate, sale.endDate)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
              <span className="text-xs font-semibold text-[var(--urgent-text-on-dark)]">
                {formatDaysLeftLabel(sale.daysLeft)}
              </span>
              <button
                type="button"
                onClick={() => onBrowseDeals?.(sale)}
                className="inline-flex min-h-11 items-center rounded-lg bg-[var(--accent-fill)] px-3 py-1.5 text-xs font-semibold text-white transition-colors motion-reduce:transition-none hover:bg-[var(--accent-fill-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]"
              >
                Browse deals
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
