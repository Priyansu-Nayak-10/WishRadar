import React, { useState } from 'react'
import {
  formatDaysLeftLabel,
  formatDaysUntilLabel,
  formatSaleDateRange,
  groupSalesByMonth,
} from '../lib/saleCalendar'
import PlatformIcons from './PlatformIcons'
import { ChevronDownIcon } from './icons'

export default function SaleTimeline({ sales }) {
  const [expandedId, setExpandedId] = useState(null)
  const monthGroups = groupSalesByMonth(sales)

  if (monthGroups.length === 0) return null

  return (
    <div className="space-y-6" aria-label="Upcoming and active sales timeline">
      {monthGroups.map((group) => (
        <section key={group.monthKey} className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {group.monthLabel}
          </h3>

          <div className="relative space-y-2.5 pl-6 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-[var(--border-strong)]">
            {group.sales.map((sale) => {
              const isExpanded = expandedId === sale.id
              const panelId = `sale-tip-${sale.id}`
              const countdownLabel = sale.isLive
                ? formatDaysLeftLabel(sale.daysLeft)
                : formatDaysUntilLabel(sale.daysUntilStart)
              const isUrgentCountdown = sale.isLive || sale.isSoon

              return (
                <div key={sale.id} className="relative">
                  {/* Timeline dot */}
                  <span
                    aria-hidden="true"
                    className={`absolute -left-6 top-4 flex h-[15px] w-[15px] items-center justify-center rounded-full border-2 border-[var(--bg)] ${
                      sale.isLive
                        ? 'bg-[var(--success)] shadow-[0_0_8px_rgba(134,239,74,0.45)]'
                        : sale.isSoon
                          ? 'bg-[var(--accent)]'
                          : 'bg-[var(--border-strong)]'
                    }`}
                  />

                  <div
                    className={`overflow-hidden rounded-xl border bg-[var(--surface)] transition-colors motion-reduce:transition-none ${
                      isExpanded
                        ? 'border-[var(--accent)] shadow-[0_0_0_1px_rgba(22,140,255,0.28)]'
                        : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      onClick={() => setExpandedId(isExpanded ? null : sale.id)}
                      className="flex w-full flex-col gap-2 px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="shrink-0">
                          <PlatformIcons platforms={sale.stores} size={15} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-[var(--text)] sm:text-base">
                              {sale.name}
                            </span>
                            {sale.isLive && (
                              <span className="inline-flex items-center rounded bg-[var(--badge-discount-bg)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--badge-discount-text)]">
                                Live
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">
                            {formatSaleDateRange(sale.startDate, sale.endDate)}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-between gap-2.5 sm:justify-end">
                        <span
                          className={`text-xs font-semibold ${
                            isUrgentCountdown
                              ? 'text-[var(--urgent-text-on-dark)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {countdownLabel}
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

                        <ChevronDownIcon
                          size={16}
                          className={`text-[var(--text-muted)] transition-transform motion-reduce:transition-none ${
                            isExpanded ? 'rotate-180 text-[var(--accent)]' : ''
                          }`}
                        />
                      </div>
                    </button>

                    {isExpanded && (
                      <div
                        id={panelId}
                        className="border-t border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm"
                      >
                        <p>{sale.tip}</p>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
