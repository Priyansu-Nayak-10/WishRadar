import { useEffect, useId, useRef } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { CloseIcon } from './icons'
import '../styles/mobileFilterSheet.css'

/**
 * Mobile horizontal scrollable chip strip + "Filters" trigger button (<= 640px).
 * Scrolls active chip into view automatically when its key changes.
 */
export function MobileFilterBar({
  chips,
  activeKey,
  filterCount = 0,
  onOpenFilters,
  triggerRef,
  ariaLabel = 'Filter options',
}) {
  const scrollRef = useRef(null)

  useEffect(() => {
    const container = scrollRef.current
    if (!container) return
    const active = container.querySelector('.is-active, [aria-pressed="true"]')
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' })
    }
  }, [activeKey])

  return (
    <div className="wr-mfilter-bar" role="region" aria-label={ariaLabel}>
      <div className="wr-mfilter-scroll-wrap">
        <div className="wr-mfilter-scroll" ref={scrollRef}>
          {chips}
        </div>
      </div>
      <button
        ref={triggerRef}
        type="button"
        className={`wr-mfilter-btn ${filterCount > 0 ? 'is-active' : ''}`}
        onClick={onOpenFilters}
        aria-haspopup="dialog"
      >
        <SlidersHorizontal size={15} aria-hidden="true" />
        <span>Filters</span>
        {filterCount > 0 && (
          <span className="wr-mfilter-badge" aria-label={`${filterCount} active filters`}>
            {filterCount}
          </span>
        )}
      </button>
    </div>
  )
}

/**
 * Shared accessible bottom-sheet dialog for mobile filters and sort controls.
 * Locks body scroll, traps focus, closes on Escape or backdrop click, and restores focus.
 */
export default function MobileFilterSheet({
  open,
  onClose,
  onReset,
  resultCountLabel = 'Show results',
  title = 'Filters & Sort',
  triggerRef,
  children,
}) {
  const titleId = useId()
  const sheetRef = useRef(null)
  const closeBtnRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined

    const triggerEl = triggerRef?.current
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus({ preventScroll: true })
    }, 0)

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose?.()
        return
      }
      if (e.key === 'Tab' && sheetRef.current) {
        const focusable = sheetRef.current.querySelectorAll(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
        )
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', handleKeyDown)
      triggerEl?.focus?.({ preventScroll: true })
    }
  }, [open, onClose, triggerRef])

  if (!open) return null

  return (
    <div
      className="mfs-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div
        ref={sheetRef}
        className="mfs-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="mfs-header">
          <h2 id={titleId} className="mfs-title">
            {title}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="mfs-close"
            onClick={onClose}
            aria-label="Close filters"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="mfs-body">{children}</div>

        <div className="mfs-footer">
          {onReset && (
            <button type="button" className="mfs-reset" onClick={onReset}>
              Reset
            </button>
          )}
          <button type="button" className="mfs-apply" onClick={onClose}>
            {resultCountLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
