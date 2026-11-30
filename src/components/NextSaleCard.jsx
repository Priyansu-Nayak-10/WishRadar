import React from 'react'
import {
  formatDaysLeftLabel,
  formatDaysUntilLabel,
  formatSaleDateRange,
} from '../lib/saleCalendar'
import PlatformIcons from './PlatformIcons'
import { SaleThemeSvg } from './SaleThemeArt'
import { getSaleTheme } from '../lib/saleThemes'

export default function NextSaleCard({ sale }) {
  if (!sale) return null

  const theme = getSaleTheme(sale.theme)
  const hasImage = Boolean(sale.image && sale.image.trim())
  const dateRange = formatSaleDateRange(sale.startDate, sale.endDate)
  const countdownText = sale.isLive
    ? formatDaysLeftLabel(sale.daysLeft)
    : formatDaysUntilLabel(sale.daysUntilStart)

  return (
    <article
      className="relative overflow-hidden rounded-2xl border bg-[var(--surface)] p-5 sm:p-6"
      style={{
        borderColor: theme.borderColor,
        backgroundImage: hasImage ? `url(${sale.image})` : theme.gradient,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {!hasImage && (
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-1/2 sm:w-2/5"
          aria-hidden="true"
        >
          <SaleThemeSvg theme={sale.theme} />
        </div>
      )}

      {/* Dark gradient fade on the left for readable foreground copy */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(6, 11, 22, 0.94) 0%, rgba(6, 11, 22, 0.84) 55%, rgba(6, 11, 22, 0.28) 100%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 max-w-xl space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-hover)]">
              {sale.isLive ? 'Happening now' : 'Next big sale'}
            </span>
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                sale.confirmed
                  ? 'bg-[var(--c-ok-soft)] text-[var(--c-ok)]'
                  : 'bg-[var(--surface-2)] text-[var(--text-muted)]'
              }`}
            >
              {sale.confirmed ? 'Confirmed' : 'Expected'}
            </span>
            <PlatformIcons platforms={sale.stores} size={14} />
          </div>

          <h3 className="text-xl font-bold tracking-tight text-[var(--text)] sm:text-2xl">
            {sale.name}
          </h3>

          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            {sale.tip}
          </p>
        </div>

        <div className="flex shrink-0 flex-row items-baseline justify-between gap-3 border-t border-white/10 pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
          <span className="text-sm font-bold text-[var(--urgent-text-on-dark)] sm:text-base">
            {countdownText}
          </span>
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {dateRange}
          </span>
        </div>
      </div>
    </article>
  )
}
