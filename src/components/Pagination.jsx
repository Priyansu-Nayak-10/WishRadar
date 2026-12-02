import { useState } from 'react'
import '../styles/pagination.css'

export default function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  ariaLabel = 'Pagination',
  showFirstLast = false,
  showGoTo = false,
}) {
  const [goInput, setGoInput] = useState('')

  if (totalPages <= 1) return null

  const showExtended = showFirstLast || (showGoTo && totalPages > 7)

  const getPageNumbers = () => {
    const pages = []
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i)
    } else {
      pages.push(1)
      if (currentPage > 3) {
        pages.push('...')
      }

      const start = Math.max(2, currentPage - 1)
      const end = Math.min(totalPages - 1, currentPage + 1)

      for (let i = start; i <= end; i++) {
        pages.push(i)
      }

      if (currentPage < totalPages - 2) {
        pages.push('...')
      }
      pages.push(totalPages)
    }
    return pages
  }

  const pageNumbers = getPageNumbers()

  const handleGoSubmit = (e) => {
    e.preventDefault()
    const num = Number.parseInt(goInput, 10)
    if (!Number.isFinite(num)) return
    const clamped = Math.min(totalPages, Math.max(1, num))
    onPageChange(clamped)
    setGoInput('')
  }

  return (
    <nav className="deals-pager" aria-label={ariaLabel}>
      {showExtended && (
        <button
          type="button"
          className="deals-pager__btn deals-pager__btn--first"
          onClick={() => onPageChange(1)}
          disabled={currentPage <= 1}
          aria-label="First page"
        >
          « First
        </button>
      )}

      <button
        type="button"
        className="deals-pager__btn deals-pager__btn--prev"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage <= 1}
        aria-label="Previous page"
      >
        ‹ Prev
      </button>

      <div className="deals-pager__numbers">
        {pageNumbers.map((p, idx) =>
          p === '...' ? (
            <span key={`ellipsis-${idx}`} className="deals-pager__ellipsis" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={`page-${p}`}
              type="button"
              className={`deals-pager__page ${p === currentPage ? 'is-active' : ''}`}
              onClick={() => onPageChange(p)}
              aria-current={p === currentPage ? 'page' : undefined}
              aria-label={`Page ${p}`}
            >
              {p}
            </button>
          )
        )}
      </div>

      <button
        type="button"
        className="deals-pager__btn deals-pager__btn--next"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage >= totalPages}
        aria-label="Next page"
      >
        Next ›
      </button>

      {showExtended && (
        <button
          type="button"
          className="deals-pager__btn deals-pager__btn--last"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage >= totalPages}
          aria-label="Last page"
        >
          Last »
        </button>
      )}

      {showGoTo && totalPages > 7 && (
        <form className="deals-pager__goto" onSubmit={handleGoSubmit}>
          <label className="sr-only" htmlFor={`${ariaLabel.replace(/\s+/g, '-').toLowerCase()}-goto`}>
            Go to page
          </label>
          <input
            id={`${ariaLabel.replace(/\s+/g, '-').toLowerCase()}-goto`}
            type="number"
            min={1}
            max={totalPages}
            inputMode="numeric"
            placeholder={`1-${totalPages}`}
            value={goInput}
            onChange={(e) => setGoInput(e.target.value)}
            className="deals-pager__goto-input"
            aria-label="Go to page number"
          />
          <button type="submit" className="deals-pager__btn deals-pager__goto-btn">
            Go
          </button>
        </form>
      )}
    </nav>
  )
}
