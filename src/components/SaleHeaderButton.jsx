import React, { useMemo } from 'react'
import { Calendar } from 'lucide-react'
import { SALES_CALENDAR } from '../data/sales'
import { useNow } from '../lib/nowStore'
import { hasLiveSale } from '../lib/saleCalendar'

export default function SaleHeaderButton({ isActive = false, onClick }) {
  const now = useNow()
  const isLive = useMemo(() => hasLiveSale(SALES_CALENDAR, now), [now])

  return (
    <a
      href="/sales"
      onClick={(e) => {
        e.preventDefault()
        onClick?.()
      }}
      aria-label="Sale calendar"
      aria-current={isActive ? 'page' : undefined}
      title="Sale calendar"
      className={`relative inline-flex h-[38px] shrink-0 items-center justify-center gap-2 rounded-full border bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--text)] transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] max-[900px]:w-[38px] max-[900px]:px-0 ${
        isActive
          ? 'border-[var(--accent)] bg-[var(--surface-2)] shadow-[0_0_0_1px_rgba(22,140,255,0.45),0_0_14px_rgba(22,140,255,0.22)]'
          : 'border-[var(--border)] hover:border-[var(--accent)] hover:bg-[var(--surface-2)]'
      }`}
    >
      <Calendar size={16} strokeWidth={2} className="shrink-0 text-[var(--accent-hover)]" aria-hidden="true" />
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap max-[900px]:hidden">
        Sale calendar
        {isLive && (
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-[var(--success)] animate-pulse motion-reduce:animate-none"
            aria-hidden="true"
          />
        )}
      </span>
      {isLive && (
        <span
          className="hidden max-[900px]:block absolute top-2 right-2 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface-2)] bg-[var(--success)]"
          aria-hidden="true"
        />
      )}
    </a>
  )
}
