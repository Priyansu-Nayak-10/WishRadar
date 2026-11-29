import React from 'react'

export default function SearchSkeleton({ rows = 4 }) {
  return (
    <div className="search-suggestions__skeleton" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="search-suggestions__skeleton-row">
          <div className="search-skeleton-bone search-skeleton-bone--thumb" />
          <div className="search-skeleton-meta">
            <div className="search-skeleton-bone search-skeleton-bone--title" />
            <div className="search-skeleton-meta__row">
              <div className="search-skeleton-bone search-skeleton-bone--year" />
              <div className="search-skeleton-bone search-skeleton-bone--rating" />
              <div className="search-skeleton-platforms">
                <div className="search-skeleton-bone search-skeleton-bone--platform" />
                <div className="search-skeleton-bone search-skeleton-bone--platform" />
                <div className="search-skeleton-bone search-skeleton-bone--platform" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
