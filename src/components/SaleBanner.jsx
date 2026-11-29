import React, { useMemo } from 'react'
import { SALES_CALENDAR } from '../data/sales'
import { useNow } from '../lib/nowStore'
import {
  formatBannerCountdown,
  getFeaturedHomeSale,
} from '../lib/saleCalendar'
import { getSaleTheme } from '../lib/saleThemes'
import { SaleThemeSvg } from './SaleThemeArt'

export default function SaleBanner({ onOpenSales }) {
  const now = useNow()
  const sale = useMemo(() => getFeaturedHomeSale(SALES_CALENDAR, now), [now])

  if (!sale) return null

  const theme = getSaleTheme(sale.theme)
  const hasImage = Boolean(sale.image && sale.image.trim())
  const countdownText = formatBannerCountdown(sale)

  return (
    <section
      className="col-span-full w-full min-w-0"
      aria-label={sale.isLive ? `Live sale: ${sale.name}` : `Next big sale: ${sale.name}`}
    >
      <a
        href="/sales"
        onClick={(e) => {
          e.preventDefault()
          onOpenSales?.()
        }}
        className="group relative flex min-h-[150px] w-full flex-row items-center justify-between gap-6 overflow-hidden rounded-[22px] border bg-[var(--surface)] px-6 py-5 text-left transition-colors motion-reduce:transition-none hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] max-[700px]:flex-col max-[700px]:items-stretch max-[700px]:gap-4 max-[700px]:px-5"
        style={{
          borderColor: theme.borderColor,
          backgroundImage: hasImage ? `url(${sale.image})` : theme.gradient,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        {!hasImage && (
          <div
            className="pointer-events-none absolute inset-y-0 right-0 h-full w-1/2"
            aria-hidden="true"
          >
            <SaleThemeSvg theme={sale.theme} />
          </div>
        )}

        {/* Dark gradient fade on the left to keep text readable */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(6, 11, 22, 0.95) 0%, rgba(6, 11, 22, 0.85) 55%, rgba(6, 11, 22, 0.3) 100%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 min-w-0 flex-1 space-y-1.5">
          {sale.isLive ? (
            <span className="inline-flex items-center rounded-md bg-[var(--badge-discount-bg)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--badge-discount-text)]">
              Live now
            </span>
          ) : (
            <span className="inline-block text-xs font-bold uppercase tracking-wider text-[#7CC2FF]">
              Next big sale
            </span>
          )}

          <h2 className="text-xl font-bold tracking-tight text-[var(--text)] sm:text-2xl">
            {sale.name}
          </h2>

          <p className="max-w-[52ch] text-sm leading-relaxed text-[var(--text-muted)]">
            {sale.tip}
          </p>
        </div>

        <div className="relative z-10 flex shrink-0 items-center justify-end gap-3 max-[700px]:justify-between max-[420px]:flex-col max-[420px]:items-stretch">
          <span className="inline-flex items-center justify-center rounded-xl border border-[var(--c-timer-border)] bg-[var(--c-timer-soft)] px-3.5 py-2 text-sm font-bold text-[var(--urgent-text-on-dark)] whitespace-nowrap">
            {countdownText}
          </span>

          <span className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-fill)] px-4 py-2.5 text-sm font-semibold text-white transition-colors motion-reduce:transition-none group-hover:bg-[var(--accent-fill-hover)] whitespace-nowrap max-[420px]:w-full">
            See sale calendar <span aria-hidden="true">→</span>
          </span>
        </div>
      </a>
    </section>
  )
}
