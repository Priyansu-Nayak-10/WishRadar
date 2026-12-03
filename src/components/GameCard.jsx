import { memo, useMemo } from 'react'
import FullBleedCard from './cards/FullBleedCard'
import PlatformIcons from './PlatformIcons'
import { SkeletonBlock } from './Skeleton'
import { buildCardImageCandidates } from '../lib/cardImages'
import { formatDealPrice } from '../lib/dealsData'
import { HeartIcon, CheckIcon, StarIcon } from './icons'

const GAME_CARD_SKELETON_BOTTOM = (
  <>
    <SkeletonBlock className="wr-game-card__skel-line wr-game-card__skel-line--title" />
    <SkeletonBlock className="wr-game-card__skel-line wr-game-card__skel-line--meta" />
    <div className="wr-game-card__skel-price-block">
      <SkeletonBlock className="wr-game-card__skel-line wr-game-card__skel-line--price" />
      <SkeletonBlock className="wr-game-card__skel-line wr-game-card__skel-line--sub" />
    </div>
  </>
)

const GameCard = memo(function GameCard({
  title = '',
  image = null,
  steamAppId = null,
  badge = null,
  year = null,
  rating = null,
  platforms = [],
  priceInfo = { state: 'no_deal' },
  wishlisted = false,
  owned = false,
  onToggleWishlist,
  onToggleOwned,
  onOpen,
  loading = false,
}) {
  const candidates = useMemo(
    () => buildCardImageCandidates({ steamAppId, image }),
    [steamAppId, image]
  )

  if (loading) {
    return (
      <FullBleedCard
        loading
        className="wr-game-card"
        skeletonBottom={GAME_CARD_SKELETON_BOTTOM}
      />
    )
  }

  const ratingStr = rating != null && Number(rating) > 0 ? Number(rating).toFixed(1) : null
  const pState = priceInfo?.state || 'no_deal'
  const showDiscountBadge = pState === 'sale' && Number(priceInfo.cut || 0) > 0

  const topLeftSlot = (badge?.label || showDiscountBadge) ? (
    <div className="wr-game-card__tags">
      {badge?.label && (
        <span
          className={`wr-badge wr-game-card__badge wr-game-card__badge--${badge.tone || 'edition'}`}
          title={badge.label}
        >
          {badge.label}
        </span>
      )}
      {showDiscountBadge && (
        <span className="wr-badge wr-badge--discount">
          {`-${Math.round(priceInfo.cut)}%`}
        </span>
      )}
    </div>
  ) : null

  const topRightSlot = (
    <>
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
    </>
  )

  return (
    <FullBleedCard
      title={title}
      imageCandidates={candidates}
      imageResetKey={`${title}|${steamAppId || ''}|${image || ''}`}
      className="wr-game-card"
      testId="game-card"
      role="button"
      tabIndex={0}
      ariaLabel={title}
      onClick={(e) => onOpen?.(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen?.(e.currentTarget)
        }
      }}
      topLeft={topLeftSlot}
      topRight={topRightSlot}
    >
      {/* Title: max 2 lines, grows upward */}
      <h3 className="wr-title wr-game-card__title" title={title} aria-label={title}>
        {title}
      </h3>

      {/* Meta line: year, rating, platform icons (fixed height reserved even when empty) */}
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

      {/* Price block: 4 states, fixed height */}
      <div className="wr-game-card__price-slot">
        {pState === 'sale' && (
          <>
            <div className="wr-game-card__price-line">
              <span className="wr-game-card__cut-pill">{`-${Math.round(priceInfo.cut || 0)}%`}</span>
              <strong className="wr-game-card__price-now">{formatDealPrice(priceInfo.price)}</strong>
              {priceInfo.regular > priceInfo.price && (
                <del className="wr-game-card__price-was">{formatDealPrice(priceInfo.regular)}</del>
              )}
            </div>
            <div className="wr-game-card__price-sub">
              {`Best price on ${priceInfo.store || 'Store'}`}
            </div>
          </>
        )}

        {pState === 'full' && (
          <>
            <div className="wr-game-card__price-line">
              <strong className="wr-game-card__price-now">{formatDealPrice(priceInfo.price)}</strong>
            </div>
            <div className="wr-game-card__price-sub">
              {`${priceInfo.store || 'Store'} · full price`}
            </div>
          </>
        )}

        {pState === 'no_deal' && (
          <>
            <div className="wr-game-card__price-muted">No active deal</div>
            <div className="wr-game-card__price-sub">
              {priceInfo.historyLow != null
                ? `Lowest ever ${formatDealPrice(priceInfo.historyLow)}`
                : '\u00A0'}
            </div>
          </>
        )}

        {pState === 'unreleased' && (
          <>
            <div className="wr-game-card__price-unreleased">Unreleased</div>
            <div className="wr-game-card__price-sub">Wishlist to get notified</div>
          </>
        )}
      </div>
    </FullBleedCard>
  )
})

export default GameCard
