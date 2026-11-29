import React from 'react'
import { Calendar } from 'lucide-react'

export default function DealsSaleLink({ onOpenSales }) {
  return (
    <div className="mt-3 flex flex-col gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0d2347] text-[#3AA0FF]"
          aria-hidden="true"
        >
          <Calendar size={16} strokeWidth={2} />
        </span>
        <p className="text-xs text-[var(--text-muted)] sm:text-sm">
          <strong className="font-semibold text-[var(--text)]">
            Waiting for a bigger discount?
          </strong>{' '}
          See which sales are live and what&apos;s coming next.
        </p>
      </div>

      <a
        href="/sales"
        onClick={(e) => {
          e.preventDefault()
          onOpenSales?.()
        }}
        className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg px-1 py-1 text-xs font-semibold text-[#3AA0FF] transition-colors motion-reduce:transition-none hover:text-[#7CC2FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:self-auto sm:text-sm"
      >
        Sale calendar <span aria-hidden="true">→</span>
      </a>
    </div>
  )
}
