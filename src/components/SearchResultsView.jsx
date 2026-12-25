import { useEffect, useMemo, useRef, useState } from 'react'
import { CloseIcon } from './icons'
import { WindowsIcon, PlayStationIcon, XboxIcon } from './icons/BrandIcons'
import CustomSelect from './CustomSelect'
import SearchResultCard from './SearchResultCard'
import {
  SEARCH_INITIAL_COUNT,
  SEARCH_LOAD_BATCH,
  SEARCH_INITIAL_SKELETONS,
  SEARCH_FILTER_CHIPS,
  mapSearchResultToCardProps,
  computeSearchFilterCounts,
  filterSearchResults,
  sortSearchResults,
  sliceSearchResults,
} from '../lib/gameCardMapper'

const SKELETON_ITEMS = Array.from({ length: SEARCH_INITIAL_SKELETONS }, (_, i) => i)
const LOAD_MORE_SKELETONS = Array.from({ length: 5 }, (_, i) => i)

const SUGGESTED_SEARCHES = ['Spider-Man', 'Grand Theft Auto V', 'Elden Ring']
const SEARCH_PLATFORMS = [
  { key: 'All', label: 'All', Icon: null },
  { key: 'PC', label: 'PC', Icon: WindowsIcon },
  { key: 'PlayStation', label: 'PlayStation', Icon: PlayStationIcon },
  { key: 'Xbox', label: 'Xbox', Icon: XboxIcon },
]
const SEARCH_SORT_OPTIONS = [
  { label: 'On sale first', value: 'sale_first' },
  { label: 'Relevance', value: 'relevant' },
  { label: 'Lowest price', value: 'price' },
  { label: 'Biggest discount', value: 'discount' },
]

export default function SearchResultsView({
  searchTerm,
  searchResults,
  searchLoading,
  searchError,
  activePlatform,
  onSelectPlatform,
  onClearSearch,
  onSelectSuggestion,
  onRetry,
  getGameActions,
  onOpenGameDetail,
}) {
  const [activeFilter, setActiveFilter] = useState('all')
  const [sortBy, setSortBy] = useState('sale_first')
  const [visibleCount, setVisibleCount] = useState(SEARCH_INITIAL_COUNT)
  const [loadingMore, setLoadingMore] = useState(false)
  const [prevSearchTerm, setPrevSearchTerm] = useState(searchTerm)
  const loadMoreSentinelRef = useRef(null)

  // Reset filter & visible count when the search query changes
  if (prevSearchTerm !== searchTerm) {
    setPrevSearchTerm(searchTerm)
    setActiveFilter('all')
    setVisibleCount(SEARCH_INITIAL_COUNT)
    setLoadingMore(false)
  }

  const filterCounts = useMemo(() => computeSearchFilterCounts(searchResults), [searchResults])

  const filteredResults = useMemo(
    () => filterSearchResults(searchResults, activeFilter, activePlatform),
    [searchResults, activeFilter, activePlatform]
  )

  const sortedResults = useMemo(
    () => sortSearchResults(filteredResults, sortBy),
    [filteredResults, sortBy]
  )

  const { visibleItems, hasMore } = useMemo(
    () => sliceSearchResults(sortedResults, visibleCount),
    [sortedResults, visibleCount]
  )

  // Progressive batch loading (+10) on scroll via IntersectionObserver
  useEffect(() => {
    if (!hasMore || searchLoading) return undefined
    const node = loadMoreSentinelRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return undefined

    let timerId = null
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadingMore) {
          setLoadingMore(true)
          timerId = window.setTimeout(() => {
            setVisibleCount((prev) => prev + SEARCH_LOAD_BATCH)
            setLoadingMore(false)
          }, 120)
        }
      },
      { rootMargin: '220px' }
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [hasMore, searchLoading, loadingMore])

  return (
    <div className="search-results-page">
      <div className="sr-status-strip">
        <span className="sr-radar-dot" aria-hidden="true">
          <span className="sr-radar-dot__ping" />
          <span className="sr-radar-dot__core" />
        </span>
        <span className="sr-eyebrow">Search results</span>
        <span className="sr-strip-sep" aria-hidden="true">•</span>
        <span className="sr-scanner-pill">
          <span className="sr-scanner-pill__dot" aria-hidden="true" />
          Live store scanner
        </span>
      </div>

      <header className="sr-header">
        <div className="sr-header__main">
          <h1 className="sr-title">
            Results for <em className="sr-title__query">&ldquo;{searchTerm}&rdquo;</em>
          </h1>
          {!searchLoading && !searchError && (
            <div className="sr-meta-row">
              <span className="sr-count-badge">
                <strong>{filteredResults.length}</strong>{' '}
                {filteredResults.length === 1 ? 'result' : 'results'}
                {activePlatform !== 'All' ? ` for ${activePlatform}` : ''}
              </span>
              <span className="sr-meta-hint">
                Prices tracked across Steam, Epic, Microsoft Store &amp; verified key stores
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          className="sr-clear-btn"
          onClick={onClearSearch}
        >
          <span>Clear search</span>
          <span className="sr-clear-btn__icon" aria-hidden="true">
            <CloseIcon size={13} />
          </span>
        </button>
      </header>

      <section className="sr-controls" aria-label="Search Filters">
        <div className="sr-type-filters" role="group" aria-label="Filter results by type">
          {SEARCH_FILTER_CHIPS.map((chip) => {
            const count = filterCounts[chip.id] ?? 0
            const isActive = activeFilter === chip.id
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={isActive}
                className={`sr-cat-pill ${isActive ? 'is-active' : ''}`}
                onClick={() => {
                  setActiveFilter(chip.id)
                  setVisibleCount(SEARCH_INITIAL_COUNT)
                }}
              >
                <span>{chip.label}</span>
                <span className="sr-cat-pill__count">{count}</span>
              </button>
            )
          })}
        </div>

        <div className="sr-controls__right">
          <div className="sr-platform-group" role="group" aria-label="Platform filters">
            {SEARCH_PLATFORMS.map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={activePlatform === key}
                className={`sr-platform-pill ${activePlatform === key ? 'is-active' : ''}`}
                onClick={() => {
                  onSelectPlatform(key)
                  setVisibleCount(SEARCH_INITIAL_COUNT)
                }}
              >
                {Icon && <Icon size={13} />}
                <span>{label}</span>
              </button>
            ))}
          </div>

          <CustomSelect
            options={SEARCH_SORT_OPTIONS}
            value={sortBy}
            ariaLabel="Sort search results"
            prefixLabel="Sort:"
            className="sr-sort-dropdown"
            onChange={(nextSort) => {
              setSortBy(nextSort)
              setVisibleCount(SEARCH_INITIAL_COUNT)
            }}
          />
        </div>
      </section>

      {searchLoading && (
        <div className="sr-grid" aria-busy="true" aria-label="Loading search results">
          {SKELETON_ITEMS.map((i) => (
            <SearchResultCard key={`skel-${i}`} loading />
          ))}
        </div>
      )}

      {searchError && (
        <div className="sr-state-card" role="alert">
          <div className="sr-state-card__icon" aria-hidden="true">!</div>
          <h2>Search unavailable right now</h2>
          <p>{searchError}</p>
          <button type="button" className="sr-state-card__btn" onClick={onRetry}>
            Retry search
          </button>
        </div>
      )}

      {!searchLoading && !searchError && searchResults.length === 0 && (
        <div className="sr-state-card">
          <div className="sr-state-card__icon" aria-hidden="true">?</div>
          <h2>No results for &ldquo;{searchTerm}&rdquo;.</h2>
          <p>Try the full title or check the spelling.</p>
          <div className="search-popular-searches">
            <span>Popular searches:</span>
            {SUGGESTED_SEARCHES.map((query) => (
              <button
                key={query}
                type="button"
                className="search-suggestion-link"
                onClick={() => onSelectSuggestion(query)}
              >
                {query}
              </button>
            ))}
          </div>
        </div>
      )}

      {!searchLoading && !searchError && searchResults.length > 0 && filteredResults.length === 0 && (
        <div className="sr-state-card">
          <div className="sr-state-card__icon" aria-hidden="true">⌕</div>
          <h2>No results in this filter.</h2>
          <p>Try switching back to All to see all {searchResults.length} results for &ldquo;{searchTerm}&rdquo;.</p>
          <button
            type="button"
            className="sr-state-card__btn"
            onClick={() => {
              setActiveFilter('all')
              onSelectPlatform('All')
              setVisibleCount(SEARCH_INITIAL_COUNT)
            }}
          >
            Show all results
          </button>
        </div>
      )}

      {!searchLoading && !searchError && visibleItems.length > 0 && (
        <>
          <div className="sr-grid">
            {visibleItems.map((game) => {
              const cardProps = mapSearchResultToCardProps(game)
              if (!cardProps) return null
              const platformNames = (cardProps.platforms || [])
                .map((item) => item.platform?.name)
                .filter(Boolean)
                .slice(0, 3)
                .join(', ')

              const actions = getGameActions
                ? getGameActions({
                    title: cardProps.title,
                    platform: platformNames || 'PC',
                    image: cardProps.image,
                    source: game.source || 'catalog',
                    sourceId: cardProps.id,
                    steamAppId: cardProps.steamAppId,
                  })
                : { owned: false, wishlisted: false, onToggleOwned: () => {}, onToggleWishlist: () => {} }

              return (
                <SearchResultCard
                  key={cardProps.id}
                  {...cardProps}
                  wishlisted={actions.wishlisted}
                  owned={actions.owned}
                  onToggleWishlist={actions.onToggleWishlist}
                  onToggleOwned={actions.onToggleOwned}
                  onOpen={(el) => onOpenGameDetail?.(game, el)}
                />
              )
            })}
          </div>

          {hasMore && (
            <div ref={loadMoreSentinelRef} className="search-load-more-sentinel" aria-hidden="true">
              {loadingMore && (
                <div className="sr-grid">
                  {LOAD_MORE_SKELETONS.map((i) => (
                    <SearchResultCard key={`more-skel-${i}`} loading />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
