import { useEffect, useMemo, useState, useRef, useCallback } from 'react'
import DealCard from '../components/DealCard'
import DealsSaleLink from '../components/DealsSaleLink'
import {
  FlameIcon,
  SearchIcon,
  ChevronDownIcon,
  RotateCcwIcon,
  CloseIcon,
  StarIcon,
} from '../components/icons'
import {
  MAX_PRICE_CAP,
  formatDealPrice,
  formatStoreName,
  parseDealsParams,
  serializeDealsParams,
  filterAndSortDeals,
  useDeals,
} from '../lib/dealsData'

const PAGE_SIZE = 10

const PRICE_CAP_OPTIONS = [
  { label: 'Any price', value: MAX_PRICE_CAP },
  { label: 'Under ₹500', value: 500 },
  { label: 'Under ₹1,000', value: 1000 },
  { label: 'Under ₹2,000', value: 2000 },
]

function SkeletonCard() {
  return (
    <div className="deal-card-skeleton" aria-hidden="true">
      <div className="deal-card-skeleton__media" />
      <div className="deal-card-skeleton__tags">
        <div className="deal-card-skeleton__tag" />
        <div className="deal-card-skeleton__tag deal-card-skeleton__tag--sm" />
      </div>
      <div className="deal-card-skeleton__body">
        <div className="deal-card-skeleton__title" />
        <div className="deal-card-skeleton__meta" />
        <div className="deal-card-skeleton__price" />
        <div className="deal-card-skeleton__actions">
          <div className="deal-card-skeleton__cta" />
          <div className="deal-card-skeleton__icon-btn" />
        </div>
      </div>
    </div>
  )
}

function DealsPagination({ currentPage, totalPages, onPageChange }) {
  if (totalPages <= 1) return null

  // Generate page numbers with ellipsis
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

  return (
    <nav className="deals-pager" aria-label="Deals pagination">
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
    </nav>
  )
}

export default function Deals({ getGameActions, onAvailabilityChange, onNavigate }) {
  const initialParams = useMemo(() => {
    if (typeof window === 'undefined') return parseDealsParams('')
    return parseDealsParams(window.location.search)
  }, [])

  const [store, setStore] = useState(initialParams.store)
  const [tier, setTier] = useState(initialParams.tier)
  const [minDiscount, setMinDiscount] = useState(initialParams.minDiscount)
  const [sort, setSort] = useState(initialParams.sort)
  const [searchQuery, setSearchQuery] = useState(initialParams.q)
  const [debouncedQuery, setDebouncedQuery] = useState(initialParams.q)
  const [lowestOnly, setLowestOnly] = useState(initialParams.lowestOnly)
  const [wellReviewed, setWellReviewed] = useState(initialParams.wellReviewed)
  const [maxPrice, setMaxPrice] = useState(initialParams.maxPrice)
  const [page, setPage] = useState(initialParams.page)
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false)

  const {
    deals: allDeals,
    stores,
    updatedLabel,
    isStale,
    loading,
    error,
    errorMessage,
    reload,
  } = useDeals({ subscribeToTime: true })

  const searchTimerRef = useRef(null)
  useEffect(() => () => clearTimeout(searchTimerRef.current), [])

  function handleSearchChange(e) {
    const val = e.target.value
    setSearchQuery(val)
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
    searchTimerRef.current = setTimeout(() => {
      setDebouncedQuery(val)
      setPage(1)
    }, 200)
  }

  // URL Sync
  useEffect(() => {
    if (typeof window === 'undefined') return
    const currentParams = parseDealsParams(window.location.search)
    const nextState = {
      store,
      tier,
      minDiscount,
      sort,
      q: debouncedQuery,
      lowestOnly,
      wellReviewed,
      maxPrice,
      page,
    }
    const nextQuery = serializeDealsParams(nextState)
    const currentQuery = serializeDealsParams(currentParams)

    if (nextQuery !== currentQuery) {
      window.history.replaceState({}, '', `/deals${nextQuery}`)
    }
  }, [store, tier, minDiscount, sort, debouncedQuery, lowestOnly, wellReviewed, maxPrice, page])

  useEffect(() => {
    function onPopState() {
      const p = parseDealsParams(window.location.search)
      setStore(p.store)
      setTier(p.tier)
      setMinDiscount(p.minDiscount)
      setSort(p.sort)
      setSearchQuery(p.q)
      setDebouncedQuery(p.q)
      setLowestOnly(p.lowestOnly)
      setWellReviewed(p.wellReviewed)
      setMaxPrice(p.maxPrice)
      setPage(p.page)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const storeChips = useMemo(() => {
    if (Array.isArray(stores) && stores.length > 0) {
      return stores.map((s) => ({
        id: String(s.id),
        label: formatStoreName(s.name),
      }))
    }
    return [
      { id: '61', label: 'Steam' },
      { id: '16', label: 'Epic' },
      { id: '52', label: 'EA Store' },
      { id: '48', label: 'Microsoft Store' },
    ]
  }, [stores])

  const filteredDeals = useMemo(() => {
    return filterAndSortDeals(allDeals, {
      q: debouncedQuery,
      store,
      tier,
      minDiscount,
      maxPrice,
      lowestOnly,
      wellReviewed,
      sort,
    })
  }, [allDeals, debouncedQuery, store, tier, minDiscount, maxPrice, lowestOnly, wellReviewed, sort])

  // Top Picks: Top picks from snapshot
  const topPickDeals = useMemo(() => {
    if (!Array.isArray(allDeals)) return []
    const picks = allDeals.filter((d) => d && d.topPick)
    return picks.slice(0, 8)
  }, [allDeals])

  const totalPages = Math.max(1, Math.ceil(filteredDeals.length / PAGE_SIZE))

  // Ensure current page is in valid bounds
  const safePage = Math.min(Math.max(1, page), totalPages)

  const pagedDeals = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredDeals.slice(start, start + PAGE_SIZE)
  }, [filteredDeals, safePage])

  const handlePageChange = useCallback((newPage) => {
    setPage(newPage)
    const catalogEl = document.getElementById('deals-catalog')
    if (catalogEl) {
      catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [])

  useEffect(() => {
    if (typeof onAvailabilityChange === 'function') {
      onAvailabilityChange(filteredDeals)
    }
  }, [onAvailabilityChange, filteredDeals])

  const isFiltered = Boolean(
    store !== '' ||
      tier !== 'all' ||
      minDiscount !== '0' ||
      sort !== 'deals' ||
      debouncedQuery !== '' ||
      lowestOnly ||
      wellReviewed ||
      maxPrice < MAX_PRICE_CAP
  )

  function handleResetFilters() {
    setStore('')
    setTier('all')
    setMinDiscount('0')
    setSort('deals')
    setSearchQuery('')
    setDebouncedQuery('')
    setLowestOnly(false)
    setWellReviewed(false)
    setMaxPrice(MAX_PRICE_CAP)
    setPage(1)
  }

  const headerSubtitle = [
    updatedLabel,
    isStale ? 'Prices may be out of date.' : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <section className="deals-page-redesign" aria-label="India PC Game Deals">
      <header id="deals-catalog" className="deals-header">
        <div className="deals-header__titles">
          <span className="lr-section-heading__kicker">India PC store deals</span>
          <div className="deals-header__title-row">
            <h1>
              Game <em>Deals</em>
            </h1>
            <span className="deals-count-badge">
              {loading ? 'Loading...' : `${filteredDeals.length} deals`}
            </span>
          </div>
          {headerSubtitle && (
            <p className="deals-header__sub" role={isStale ? 'status' : undefined}>
              {headerSubtitle}
            </p>
          )}
        </div>

        <div className="deals-search-box">
          <SearchIcon size={20} className="deals-search-icon" />
          <input
            type="search"
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder="Search deals by title…"
            className="deals-search-input"
            aria-label="Filter deals by title"
          />
          {searchQuery && (
            <button
              type="button"
              className="deals-search-clear"
              onClick={() => {
                setSearchQuery('')
                setDebouncedQuery('')
                setPage(1)
              }}
              aria-label="Clear search"
            >
              <CloseIcon size={14} />
            </button>
          )}
        </div>
      </header>

      {/* Top Picks Strip (Phase 6) */}
      {!loading && !searchQuery && topPickDeals.length > 0 && safePage === 1 && (
        <section className="deals-top-picks" aria-label="Top Picks">
          <div className="deals-top-picks__header">
            <span className="deals-top-picks__title">
              <StarIcon size={16} /> <strong>TOP PICKS</strong> & EDITORS&apos; CHOICE
            </span>
            <span className="deals-top-picks__subtitle">Highest reviewed deals across Steam, Epic, EA and Microsoft Store</span>
          </div>
          <div className="deals-top-picks__strip">
            {topPickDeals.map((deal) => (
              <DealCard
                key={`toppick-${deal.itadId}`}
                deal={deal}
                getGameActions={getGameActions}
              />
            ))}
          </div>
        </section>
      )}

      <div className="deals-filters-container">
        {/* Row 1: Stores and Tiers */}
        <div className="deals-filter-row" role="toolbar" aria-label="Deal filters">
          {/* Store Filter */}
          <div className="deals-chip-group" role="group" aria-label="Filter by store">
            <button
              type="button"
              className={`wr-chip ${!store ? 'is-active' : ''}`}
              onClick={() => {
                setStore('')
                setPage(1)
              }}
              aria-pressed={!store}
            >
              All Stores
            </button>
            {storeChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                className={`wr-chip ${store === chip.id ? 'is-active' : ''}`}
                onClick={() => {
                  setStore(store === chip.id ? '' : chip.id)
                  setPage(1)
                }}
                aria-pressed={store === chip.id}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <span className="deals-filter-spacer" aria-hidden="true" />

          {/* Tier Chips (Phase 6) */}
          <div className="deals-chip-group" role="group" aria-label="Filter by tier">
            <button
              type="button"
              className={`wr-chip ${tier === 'all' ? 'is-active' : ''}`}
              onClick={() => {
                setTier('all')
                setPage(1)
              }}
              aria-pressed={tier === 'all'}
            >
              All Tiers
            </button>
            <button
              type="button"
              className={`wr-chip deals-chip--tier-aaa ${tier === 'aaa' ? 'is-active' : ''}`}
              onClick={() => {
                setTier(tier === 'aaa' ? 'all' : 'aaa')
                setPage(1)
              }}
              aria-pressed={tier === 'aaa'}
            >
              AAA
            </button>
            <button
              type="button"
              className={`wr-chip deals-chip--tier-aa ${tier === 'aa' ? 'is-active' : ''}`}
              onClick={() => {
                setTier(tier === 'aa' ? 'all' : 'aa')
                setPage(1)
              }}
              aria-pressed={tier === 'aa'}
            >
              AA
            </button>
            <button
              type="button"
              className={`wr-chip deals-chip--tier-indie ${tier === 'indie' ? 'is-active' : ''}`}
              onClick={() => {
                setTier(tier === 'indie' ? 'all' : 'indie')
                setPage(1)
              }}
              aria-pressed={tier === 'indie'}
            >
              Indie
            </button>
          </div>
        </div>

        {/* Row 2: Discount, Toggles, Sort */}
        <div className="deals-filter-row deals-filter-row--secondary" role="toolbar" aria-label="Secondary filters">
          {/* Discount Buckets */}
          <div className="deals-chip-group" role="group" aria-label="Filter by discount">
            <button
              type="button"
              className={`wr-chip ${minDiscount === '0' ? 'is-active' : ''}`}
              onClick={() => {
                setMinDiscount('0')
                setPage(1)
              }}
              aria-pressed={minDiscount === '0'}
            >
              Any Cut
            </button>
            <button
              type="button"
              className={`wr-chip ${minDiscount === '25' ? 'is-active' : ''}`}
              onClick={() => {
                setMinDiscount(minDiscount === '25' ? '0' : '25')
                setPage(1)
              }}
              aria-pressed={minDiscount === '25'}
            >
              25%+
            </button>
            <button
              type="button"
              className={`wr-chip ${minDiscount === '50' ? 'is-active' : ''}`}
              onClick={() => {
                setMinDiscount(minDiscount === '50' ? '0' : '50')
                setPage(1)
              }}
              aria-pressed={minDiscount === '50'}
            >
              50%+
            </button>
            <button
              type="button"
              className={`wr-chip ${minDiscount === '75' ? 'is-active' : ''}`}
              onClick={() => {
                setMinDiscount(minDiscount === '75' ? '0' : '75')
                setPage(1)
              }}
              aria-pressed={minDiscount === '75'}
            >
              75%+
            </button>
          </div>

          {/* Price Cap Filter Chips */}
          <div className="deals-chip-group" role="group" aria-label="Filter by maximum price">
            {PRICE_CAP_OPTIONS.map((opt) => {
              const isActive = opt.value >= MAX_PRICE_CAP ? maxPrice >= MAX_PRICE_CAP : maxPrice === opt.value
              return (
                <button
                  key={opt.label}
                  type="button"
                  className={`wr-chip deals-chip--price ${isActive ? 'is-active' : ''}`}
                  onClick={() => {
                    setMaxPrice(opt.value)
                    setPage(1)
                  }}
                  aria-pressed={isActive}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>

          {/* Lowest Ever Toggle */}
          <button
            type="button"
            className={`wr-chip deals-chip--lowest ${lowestOnly ? 'is-active' : ''}`}
            onClick={() => {
              setLowestOnly(!lowestOnly)
              setPage(1)
            }}
            aria-pressed={lowestOnly}
            title="Filter by games at their lowest recorded price"
          >
            <FlameIcon size={14} /> Lowest ever
          </button>

          {/* Well Reviewed Toggle (Phase 6) */}
          <button
            type="button"
            className={`wr-chip deals-chip--reviewed ${wellReviewed ? 'is-active' : ''}`}
            onClick={() => {
              setWellReviewed(!wellReviewed)
              setPage(1)
            }}
            aria-pressed={wellReviewed}
            title="Show only games with 75%+ positive reviews"
          >
            ★ Well reviewed
          </button>

          {/* Sort Select (Phase 6) */}
          <div className="deals-sort-wrapper">
            <select
              className="wr-chip deals-sort-select"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value)
                setPage(1)
              }}
              aria-label="Sort deals"
            >
              <option value="deals">Best deals</option>
              <option value="savings">Biggest discount</option>
              <option value="price">Lowest price</option>
              <option value="newest">Newest release</option>
              <option value="expiry">Ending soon</option>
            </select>
            <ChevronDownIcon size={16} className="deals-sort-chevron" />
          </div>

          <button
            type="button"
            className={`deals-more-btn ${moreFiltersOpen ? 'is-open' : ''}`}
            onClick={() => setMoreFiltersOpen(!moreFiltersOpen)}
            aria-expanded={moreFiltersOpen}
            aria-controls="deals-more-filters-panel"
          >
            More filters <ChevronDownIcon size={16} />
          </button>

          {isFiltered && (
            <button
              type="button"
              className="deals-active-reset-btn"
              onClick={handleResetFilters}
              title="Reset all filters to default"
            >
              <RotateCcwIcon size={12} strokeWidth={2.5} />
              Reset filters
            </button>
          )}
        </div>

        {moreFiltersOpen && (
          <div
            id="deals-more-filters-panel"
            className="deals-more-panel"
            role="region"
            aria-label="Additional filters"
          >
            <div className="deals-filter-field">
              <label className="deals-range-label" htmlFor="deals-max-price">
                Max Price:{' '}
                <strong>
                  {maxPrice >= MAX_PRICE_CAP ? `${formatDealPrice(MAX_PRICE_CAP)}+` : formatDealPrice(maxPrice)}
                </strong>
              </label>
              <input
                id="deals-max-price"
                type="range"
                min="0"
                max={MAX_PRICE_CAP}
                step="250"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(Number(e.target.value))
                  setPage(1)
                }}
                className="deals-range-slider"
              />
              <div className="deals-quick-prices">
                <button
                  type="button"
                  className={`wr-chip wr-chip--sm ${maxPrice === 500 ? 'is-active' : ''}`}
                  onClick={() => {
                    setMaxPrice(500)
                    setPage(1)
                  }}
                >
                  Under ₹500
                </button>
                <button
                  type="button"
                  className={`wr-chip wr-chip--sm ${maxPrice === 1000 ? 'is-active' : ''}`}
                  onClick={() => {
                    setMaxPrice(1000)
                    setPage(1)
                  }}
                >
                  Under ₹1,000
                </button>
                <button
                  type="button"
                  className={`wr-chip wr-chip--sm ${maxPrice === 2000 ? 'is-active' : ''}`}
                  onClick={() => {
                    setMaxPrice(2000)
                    setPage(1)
                  }}
                >
                  Under ₹2,000
                </button>
                <button
                  type="button"
                  className={`wr-chip wr-chip--sm ${maxPrice >= MAX_PRICE_CAP ? 'is-active' : ''}`}
                  onClick={() => {
                    setMaxPrice(MAX_PRICE_CAP)
                    setPage(1)
                  }}
                >
                  Any price
                </button>
              </div>
            </div>
          </div>
        )}

        <DealsSaleLink onOpenSales={() => onNavigate?.('sales')} />
      </div>

      {error && (
        <div className="deals-error-box" role="alert">
          <p>{errorMessage || 'Could not load deals. Check your connection and try again.'}</p>
          <button
            type="button"
            onClick={reload}
            className="deals-retry-btn"
            aria-label="Retry loading deals"
          >
            Retry
          </button>
        </div>
      )}

      {/* Grid: Exactly 10 cards per page (5 columns x 2 rows on desktop) */}
      <div className="deals-grid-redesign" role="region" aria-label="Deals list" aria-busy={loading}>
        {loading
          ? Array.from({ length: 10 }).map((_, i) => <SkeletonCard key={`skel-${i}`} />)
          : pagedDeals.map((deal) => (
              <DealCard
                key={deal.itadId}
                deal={deal}
                getGameActions={getGameActions}
              />
            ))}
      </div>

      {!loading && !error && filteredDeals.length === 0 && (
        <div className="deals-empty-state">
          <p className="deals-empty-title">No deals match these filters.</p>
          <p className="deals-empty-desc">
            Try adjusting your search query, increasing the maximum price, or lowering the minimum discount.
          </p>
          <button
            type="button"
            className="deals-reset-btn"
            onClick={handleResetFilters}
          >
            Reset filters
          </button>
        </div>
      )}

      {/* Numbered Pagination (10 per page, compact pager with ellipsis) */}
      {!loading && !error && filteredDeals.length > PAGE_SIZE && (
        <DealsPagination
          currentPage={safePage}
          totalPages={totalPages}
          onPageChange={handlePageChange}
        />
      )}
    </section>
  )
}
