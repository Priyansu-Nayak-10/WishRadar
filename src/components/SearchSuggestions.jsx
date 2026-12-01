import { memo } from 'react'
import SafeImage from './SafeImage'
import PlatformIcons from './PlatformIcons'
import SearchSkeleton from './SearchSkeleton'
import { rawgImage } from '../lib/rawgImage'
import { formatDealPrice } from '../lib/dealsData'

export const SearchSuggestions = memo(function SearchSuggestions({
  suggestions = [],
  loading = false,
  error = null,
  query = '',
  highlightedIndex = -1,
  listId = 'search-suggestions-list',
  onSelectGame,
  onSubmitSearch,
  onHoverIndex,
}) {
  return (
    <div
      className="search-suggestions"
      id={listId}
      role="listbox"
      aria-label="Search suggestions"
      onMouseDown={(e) => e.preventDefault()}
    >
      {/* 1. Loading Skeleton */}
      {loading && suggestions.length === 0 && (
        <SearchSkeleton rows={4} />
      )}

      {/* 2. Error / Missing RAWG Key Notice */}
      {!loading && error && (
        <div className="search-suggestions__notice" role="status">
          {error === 'KEY_MISSING' ? (
            <p>
              Add your free RAWG API key to <code>.env.local</code> to enable game suggestions.
            </p>
          ) : (
            <p>Suggestions unavailable right now.</p>
          )}
        </div>
      )}

      {/* 3. Empty State (No games found) */}
      {!loading && !error && suggestions.length === 0 && query.trim().length >= 2 && (
        <div className="search-suggestions__empty" role="status">
          No games found for &ldquo;{query.trim()}&rdquo;
        </div>
      )}

      {/* 4. Suggestions List */}
      {suggestions.map((game, idx) => {
        const releaseYear = game.released ? game.released.slice(0, 4) : ''
        const rating = Number(game.rating) > 0 ? Number(game.rating).toFixed(1) : null
        const title = game.title || game.name || ''
        const bestPrice = game.bestPrice
        const showEditionBadge = Boolean(game.editionLabel && game.editionLabel !== 'Base Game')

        return (
          <div
            key={game.id || game.itadId}
            id={`${listId}-opt-${idx}`}
            role="option"
            aria-selected={highlightedIndex === idx}
            className={`search-suggestions__item ${
              highlightedIndex === idx ? 'is-active' : ''
            }`}
            onClick={(e) => {
              e.preventDefault()
              if (onSelectGame) onSelectGame(game)
            }}
            onMouseEnter={() => {
              if (onHoverIndex) onHoverIndex(idx)
            }}
          >
            <SafeImage
              steamAppID={game.steamAppId}
              src={rawgImage(game.image || game.background_image, 200)}
              alt=""
              className="search-suggestions__thumb"
              loading="eager"
              width={64}
              height={40}
              fallbackText={title.slice(0, 1)}
            />
            <div className="search-suggestions__info">
              <div className="search-suggestions__title-row">
                <strong className="search-suggestions__title">{title}</strong>
                {showEditionBadge && (
                  <span className={`wr-badge wr-badge--edition-${game.editionTone || 'edition'}`}>
                    {game.editionLabel}
                  </span>
                )}
              </div>
              <div className="search-suggestions__meta">
                {bestPrice && typeof bestPrice.price === 'number' && (
                  <span className="search-suggestions__price">
                    {bestPrice.cut > 0 && (
                      <span className="search-suggestions__cut">-{bestPrice.cut}%</span>
                    )}
                    <span>{formatDealPrice(bestPrice.price)}</span>
                    {bestPrice.store && <span className="search-suggestions__store">· {bestPrice.store}</span>}
                  </span>
                )}
                {bestPrice && (releaseYear || rating) && <span>·</span>}
                {releaseYear && <span>{releaseYear}</span>}
                {releaseYear && rating && <span>·</span>}
                {rating && <span className="search-suggestions__rating">★ {rating}</span>}
                {!bestPrice && game.platforms?.length > 0 && (
                  <div className="search-suggestions__platforms">
                    <PlatformIcons platforms={game.platforms} size={14} />
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      })}

      {/* 5. "See all results" Row */}
      {suggestions.length > 0 && (
        <button
          type="button"
          id={`${listId}-opt-${suggestions.length}`}
          role="option"
          aria-selected={highlightedIndex === suggestions.length}
          className={`search-suggestions__see-all ${
            highlightedIndex === suggestions.length ? 'is-active' : ''
          }`}
          onClick={(e) => {
            e.preventDefault()
            if (onSubmitSearch) onSubmitSearch(query)
          }}
          onMouseEnter={() => {
            if (onHoverIndex) onHoverIndex(suggestions.length)
          }}
        >
          Search for &ldquo;{query.trim()}&rdquo;
        </button>
      )}
    </div>
  )
})

export default SearchSuggestions
