import { memo, useEffect, useMemo, useState } from 'react'
import PlatformIcons from './PlatformIcons'
import { formatDealPrice } from '../lib/dealsData'
import { HeartIcon, CheckIcon, StarIcon } from './icons'

const FALLBACK_COLORS = [
  '#1A2C47',
  '#26234A',
  '#1C383B',
  '#3B253A',
  '#2B3322',
  '#3A2B1D',
]

function getTitleFallbackStyle(title = '') {
  const str = String(title || 'Game')
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  }
  const bg = FALLBACK_COLORS[hash % FALLBACK_COLORS.length]
  const words = str.trim().split(/\s+/).filter(Boolean)
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : str.trim().slice(0, 2).toUpperCase() || 'G'
  return { bg, initials }
}

function buildImageCandidates(image, steamAppId) {
  const list = []
  if (image && typeof image === 'string' && image.trim()) {
    list.push(image.trim())
  }
  if (steamAppId && steamAppId !== '0' && steamAppId !== 'null') {
    list.push(`https://cdn.cloudflare.steamstatic.com/steam/apps/${steamAppId}/capsule_616x353.jpg`)
    list.push(`https://cdn.cloudflare.steamstatic.com/steam/apps/${steamAppId}/header.jpg`)
  }
  return list
}

const GameCard = memo(function GameCard({
  title = '',
  image = null,
  steamAppId = null,
  badge = null,
  year = null,
  rating = null,
  platforms = [],
  genres = [],
  priceInfo = { state: 'no_deal' },
  wishlisted = false,
  owned = false,
  onToggleWishlist,
  onToggleOwned,
  onOpen,
  loading = false,
}) {
  const candidates = useMemo(() => buildImageCandidates(image, steamAppId), [image, steamAppId])
  const [candidateIdx, setCandidateIdx] = useState(0)

  useEffect(() => {
    setCandidateIdx(0)
  }, [image, steamAppId])

  if (loading) {
    return (
      <article className="wr-game-card wr-game-card--skeleton" aria-hidden="true">
        <div className="wr-game-card__art lr-skeleton" />
        <div className="wr-game-card__body">
          <div className="wr-game-card__title-slot">
            <div className="wr-game-card__skel-line wr-game-card__skel-line--title lr-skeleton" />
            <div className="wr-game-card__skel-line wr-game-card__skel-line--title-sm lr-skeleton" />
          </div>
          <div className="wr-game-card__meta-slot">
            <div className="wr-game-card__skel-line wr-game-card__skel-line--meta lr-skeleton" />
          </div>
          <div className="wr-game-card__genres-slot">
            <div className="wr-game-card__skel-chip lr-skeleton" />
            <div className="wr-game-card__skel-chip lr-skeleton" />
          </div>
          <div className="wr-game-card__price-slot">
            <div className="wr-game-card__skel-line wr-game-card__skel-line--price lr-skeleton" />
            <div className="wr-game-card__skel-line wr-game-card__skel-line--sub lr-skeleton" />
          </div>
        </div>
      </article>
    )
  }

  const currentSrc = candidates[candidateIdx] || null
  const fallback = getTitleFallbackStyle(title)
  const visibleGenres = Array.isArray(genres) ? genres.slice(0, 2) : []
  const ratingStr = rating != null && Number(rating) > 0 ? Number(rating).toFixed(1) : null
  const pState = priceInfo?.state || 'no_deal'

  return (
    <article
      className="wr-game-card"
      data-testid="game-card"
      role="button"
      tabIndex={0}
      aria-label={title}
      onClick={(e) => onOpen?.(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen?.(e.currentTarget)
        }
      }}
    >
      {/* Zone 1: Artwork */}
      <div className="wr-game-card__art">
        {currentSrc ? (
          <img
            src={currentSrc}
            alt={title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="wr-game-card__img"
            onError={() => setCandidateIdx((prev) => prev + 1)}
          />
        ) : (
          <div
            className="wr-game-card__art-fallback"
            style={{ backgroundColor: fallback.bg }}
            aria-hidden="true"
          >
            <span>{fallback.initials}</span>
          </div>
        )}

        {/* Top-Right Action Buttons */}
        <div className="wr-game-card__actions">
          <button
            type="button"
            className={`wr-icon-btn wr-icon-btn--sm wr-icon-btn--round ${wishlisted ? 'is-on' : ''} ${owned ? 'is-owned' : ''}`}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              if (!owned) onToggleWishlist?.()
            }}
            disabled={owned}
            aria-pressed={Boolean(wishlisted)}
            aria-disabled={Boolean(owned)}
            aria-label={owned ? `${title} is in your library` : wishlisted ? `Remove ${title} from wishlist` : `Add ${title} to wishlist`}
            title={owned ? 'In Library (Owned)' : wishlisted ? 'In wishlist' : 'Add to wishlist'}
          >
            <HeartIcon size={15} />
          </button>
          <button
            type="button"
            className={`wr-icon-btn wr-icon-btn--sm wr-icon-btn--round ${owned ? 'is-on' : ''}`}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onToggleOwned?.()
            }}
            aria-pressed={Boolean(owned)}
            aria-label={owned ? `Remove ${title} from library` : `Mark ${title} as owned`}
            title={owned ? 'In library' : 'Mark as owned'}
          >
            <CheckIcon size={15} strokeWidth={2.4} />
          </button>
        </div>

        {/* Bottom-Left Edition/Type Badge */}
        {badge?.label && (
          <span
            className={`wr-game-card__badge wr-game-card__badge--${badge.tone || 'edition'}`}
            title={badge.label}
          >
            {badge.label}
          </span>
        )}
      </div>

      {/* Zone 2: Solid Info Panel (4 fixed-height rows) */}
      <div className="wr-game-card__body">
        <div className="wr-game-card__title-slot">
          <h3 className="wr-game-card__title" title={title}>
            {title}
          </h3>
        </div>

        <div className="wr-game-card__meta-slot">
          {year && <span className="wr-game-card__year">{year}</span>}
          {year && ratingStr && <span className="wr-game-card__sep">&middot;</span>}
          {ratingStr && (
            <span className="wr-game-card__rating">
              <StarIcon size={13} /> {ratingStr}
            </span>
          )}
          {(year || ratingStr) && platforms?.length > 0 && (
            <span className="wr-game-card__sep">&middot;</span>
          )}
          {platforms?.length > 0 && (
            <div className="wr-game-card__platforms" aria-label="Platforms">
              <PlatformIcons platforms={platforms} size={14} maxIcons={3} />
            </div>
          )}
        </div>

        <div className="wr-game-card__genres-slot">
          {visibleGenres.map((genre) => {
            const label = typeof genre === 'string' ? genre : genre?.name
            if (!label) return null
            return (
              <span key={label} className="wr-game-card__genre-chip">
                {label}
              </span>
            )
          })}
        </div>

        <div className="wr-game-card__price-slot">
          {pState === 'sale' && (
            <>
              <div className="wr-game-card__price-line">
                <span className="wr-game-card__cut-pill">-{Math.round(priceInfo.cut || 0)}%</span>
                <strong className="wr-game-card__price-now">{formatDealPrice(priceInfo.price)}</strong>
                {priceInfo.regular > priceInfo.price && (
                  <del className="wr-game-card__price-was">{formatDealPrice(priceInfo.regular)}</del>
                )}
              </div>
              <div className="wr-game-card__price-sub">
                Best price on {priceInfo.store || 'Store'}
              </div>
            </>
          )}

          {pState === 'full' && (
            <>
              <div className="wr-game-card__price-line">
                <strong className="wr-game-card__price-now">{formatDealPrice(priceInfo.price)}</strong>
              </div>
              <div className="wr-game-card__price-sub">
                {priceInfo.store || 'Store'} &middot; full price
              </div>
            </>
          )}

          {pState === 'no_deal' && (
            <>
              <div className="wr-game-card__price-muted">No active deal</div>
              {priceInfo.historyLow != null && (
                <div className="wr-game-card__price-sub">
                  Lowest ever {formatDealPrice(priceInfo.historyLow)}
                </div>
              )}
            </>
          )}

          {pState === 'unreleased' && (
            <>
              <div className="wr-game-card__price-unreleased">Unreleased</div>
              <div className="wr-game-card__price-sub">Wishlist to get notified</div>
            </>
          )}
        </div>
      </div>
    </article>
  )
})

export default GameCard
