import React from 'react'
import { Library } from 'lucide-react'

export default function LibraryHeaderButton({
  isActive = false,
  count = 0,
  onClick,
}) {
  return (
    <a
      href="/library"
      onClick={(e) => {
        e.preventDefault()
        onClick?.()
      }}
      aria-label={`My Library (${count})`}
      aria-current={isActive ? 'page' : undefined}
      title="My Library"
      className={`relative inline-flex h-[38px] shrink-0 items-center justify-center gap-2 rounded-full border bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--text)] transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] max-[900px]:w-[38px] max-[900px]:px-0 ${
        isActive
          ? 'border-[var(--accent)] bg-[var(--surface-2)] shadow-[0_0_0_1px_rgba(22,140,255,0.45),0_0_14px_rgba(22,140,255,0.22)]'
          : 'border-[var(--border)] hover:border-[var(--accent)] hover:bg-[var(--surface-2)]'
      }`}
    >
      <Library
        size={16}
        strokeWidth={2}
        className="shrink-0 text-[var(--accent-hover)]"
        aria-hidden="true"
      />
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap max-[900px]:hidden">
        Library
        {count > 0 && (
          <span
            className="inline-flex items-center justify-center rounded-full bg-[var(--surface)] border border-[var(--border)] px-1.5 py-0.2 text-xs font-semibold text-[var(--text-muted)] min-w-[20px]"
            aria-label={`${count} games owned`}
          >
            {count}
          </span>
        )}
      </span>
      {count > 0 && (
        <span
          className="hidden max-[900px]:inline-flex absolute -top-1 -right-1 items-center justify-center rounded-full bg-[var(--accent)] text-white text-[10px] font-bold px-1.5 py-0.5 min-w-[18px] border-2 border-[var(--surface-2)] shadow-sm"
          aria-hidden="true"
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </a>
  )
}
