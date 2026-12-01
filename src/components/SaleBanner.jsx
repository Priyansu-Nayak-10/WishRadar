import React, { useMemo } from 'react'
import { SALES_CALENDAR } from '../data/sales'
import { useSecondNow } from '../lib/nowStore'
import {
  computeSaleCountdown,
  getFeaturedHomeSale,
} from '../lib/saleCalendar'
import { getSaleTheme } from '../lib/saleThemes'
import { SaleThemeSvg } from './SaleThemeArt'

function pad2(val) {
  return String(Math.max(0, Math.floor(val))).padStart(2, '0')
}

export default function SaleBanner({ onOpenSales }) {
  const now = useSecondNow()
  const sale = useMemo(() => getFeaturedHomeSale(SALES_CALENDAR, now), [now])
  const countdown = useMemo(() => computeSaleCountdown(sale, now), [sale, now])

  if (!sale || !countdown) return null

  const theme = getSaleTheme(sale.theme)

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
        className="sale-banner-card group"
        style={{ borderColor: theme.borderColor }}
      >
        {/* Flat sale-themed SVG motif on the right */}
        <div className="sale-banner-card__art" aria-hidden="true">
          <SaleThemeSvg theme={sale.theme} />
        </div>

        {/* Left: Solid Copy Block */}
        <div className="sale-banner-card__copy">
          {sale.isLive ? (
            <span className="sale-banner-pill sale-banner-pill--live">
              Live now
            </span>
          ) : (
            <span className="sale-banner-pill sale-banner-pill--upcoming">
              Next big sale
            </span>
          )}

          <h2 className="sale-banner-card__title">
            {sale.name}
          </h2>

          <p className="sale-banner-card__tip">
            {sale.tip}
          </p>
        </div>

        {/* Right: Live Countdown Clock + CTA */}
        <div className="sale-banner-card__right">
          {countdown.isEnded ? (
            <span className="sale-countdown-ended" role="status">
              Sale ended
            </span>
          ) : (
            <div
              className={`sale-countdown ${countdown.isUrgent ? 'sale-countdown--urgent' : ''}`}
              role="timer"
              aria-live="off"
              aria-label={countdown.srLabel}
            >
              <span className="sale-countdown__label">{countdown.label}</span>
              <div className="sale-countdown__boxes">
                {countdown.showDays && (
                  <>
                    <div className="sale-countdown__box">
                      <span className="sale-countdown__num">{pad2(countdown.days)}</span>
                      <span className="sale-countdown__unit">D</span>
                    </div>
                    <span className="sale-countdown__sep" aria-hidden="true">:</span>
                  </>
                )}
                <div className="sale-countdown__box">
                  <span className="sale-countdown__num">{pad2(countdown.hours)}</span>
                  <span className="sale-countdown__unit">H</span>
                </div>
                <span className="sale-countdown__sep" aria-hidden="true">:</span>
                <div className="sale-countdown__box">
                  <span className="sale-countdown__num">{pad2(countdown.minutes)}</span>
                  <span className="sale-countdown__unit">M</span>
                </div>
                <span className="sale-countdown__sep" aria-hidden="true">:</span>
                <div className="sale-countdown__box">
                  <span className="sale-countdown__num">{pad2(countdown.seconds)}</span>
                  <span className="sale-countdown__unit">S</span>
                </div>
              </div>
            </div>
          )}

          <span className="sale-banner-card__cta">
            See sale calendar <span aria-hidden="true">→</span>
          </span>
        </div>

        {/* Thin elapsed progress bar for live sales */}
        {countdown.isLive && (
          <div
            className="sale-banner-card__progress-track"
            aria-hidden="true"
          >
            <div
              className={`sale-banner-card__progress-fill ${countdown.isUrgent ? 'is-urgent' : ''}`}
              style={{ width: `${countdown.progressPercent}%` }}
            />
          </div>
        )}
      </a>
    </section>
  )
}
