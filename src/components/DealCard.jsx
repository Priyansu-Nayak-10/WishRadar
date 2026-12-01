import { memo } from 'react'
import SafeImage from './SafeImage'
import TimeLeft from './TimeLeft'
import {
  formatStoreName,
  formatDealPrice,
  formatDealExpiry,
  formatDealTitle,
} from '../lib/dealsData'
import {
  FlameIcon,
  HeartIcon,
  CheckIcon,
  StoreIcon,
  SteamIcon,
} from './icons'

const DealCard = memo(function DealCard({
  deal,
  getGameActions,
}) {
  if (!deal || !deal.itadId) return null

  const resolvedStore = formatStoreName(deal.shop?.name || 'PC Store')
  const discount = Math.round(Number(deal.cut || 0))
  const salePrice = Number(deal.price || 0)
  const regularPrice = Number(deal.regular || 0)
  const expiryLabel = formatDealExpiry(deal.expiry)
  const displayTitle = formatDealTitle(deal.title) || deal.title || 'Game'
  const finalDealUrl = deal.directUrl || deal.url || '#'

  const actions =
    typeof getGameActions === 'function'
      ? getGameActions({
          title: deal.title || 'Game',
          platform: resolvedStore,
          image: deal.image,
          source: 'deal',
          sourceId: deal.itadId,
          url: finalDealUrl,
        })
      : { owned: false, wishlisted: false, onToggleOwned: () => {}, onToggleWishlist: () => {} }

  return (
    <article className="deal-card-redesign" data-testid="deal-card">
      {/* Background Image covering entire card */}
      <div className="deal-card__media">
        <SafeImage
          steamAppID={deal.steamAppId}
          src={deal.image}
          alt={displayTitle}
          className="deal-card__image"
          fallbackText={displayTitle.slice(0, 1)}
        />
      </div>

      {/* Dark gradient fade over bottom of image */}
      <div className="deal-card__fade" aria-hidden="true" />

      {/* Top row: discount badge, tier badge, top pick badge, record badge, wishlist heart */}
      <div className="deal-card__tags">
        {discount > 0 && (
          <span className="wr-badge wr-badge--discount">-{discount}%</span>
        )}
        {deal.tier && (
          <span
            className={`wr-badge wr-badge--tier-${deal.tier.toLowerCase()}`}
            title={`Tier: ${deal.tier}`}
          >
            {deal.tier}
          </span>
        )}
        {deal.topPick && (
          <span className="wr-badge wr-badge--top-pick" title="Top Pick">
            ★ Pick
          </span>
        )}
        {deal.isLowestEver ? (
          <span
            className="wr-badge wr-badge--record"
            title="Lowest ever"
            aria-label="Lowest ever"
          >
            <FlameIcon gradient={false} size={12} />
            <span className="deal-card__flag-text">Lowest</span>
          </span>
        ) : deal.isNewLow ? (
          <span
            className="wr-badge wr-badge--accent"
            title="New low"
            aria-label="New low"
          >
            <span className="deal-card__flag-text">New low</span>
          </span>
        ) : null}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            if (!actions.owned) actions.onToggleWishlist()
          }}
          disabled={actions.owned}
          className={`wr-icon-btn wr-icon-btn--round wr-icon-btn--sm ${actions.wishlisted ? 'is-on' : ''} ${actions.owned ? 'is-owned' : ''}`}
          aria-pressed={Boolean(actions.wishlisted)}
          aria-disabled={actions.owned}
          aria-label={actions.owned ? `${deal.title} is in your library` : actions.wishlisted ? `Remove ${deal.title} from wishlist` : `Add ${deal.title} to wishlist`}
          title={actions.owned ? 'In Library (Owned)' : actions.wishlisted ? 'In Wishlist' : 'Add to Wishlist'}
        >
          <HeartIcon />
        </button>
      </div>

      {/* Overlay content over the bottom fade */}
      <div className="deal-card__body">
        <h3 className="wr-title" title={deal.title}>
          {displayTitle}
        </h3>

        <div className="deal-card__meta-row">
          <span className="wr-store-chip">
            <StoreIcon store={resolvedStore} size={14} />
            {resolvedStore}
          </span>
          {deal.reviewPercent != null && (
            <span
              className="wr-review-chip"
              title={deal.reviewCount ? `${deal.reviewCount.toLocaleString()} Steam reviews (${deal.reviewPercent}% positive)` : `${deal.reviewPercent}% positive`}
            >
              ★ {deal.reviewPercent}%
            </span>
          )}
          {!deal.reviewPercent && deal.metacritic != null && (
            <span className="wr-review-chip" title={`Metascore: ${deal.metacritic}/100`}>
              MC {deal.metacritic}
            </span>
          )}
          {expiryLabel ? (
            <TimeLeft endDate={deal.expiry} label={expiryLabel} />
          ) : null}
        </div>

        <div className="deal-card__prices-row">
          <strong className="wr-price-sale">
            {formatDealPrice(salePrice)}
          </strong>
          {regularPrice > salePrice && (
            <del className="wr-price-old">
              {formatDealPrice(regularPrice)}
            </del>
          )}
        </div>

        <div className="deal-card__actions-row">
          <a
            href={finalDealUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="wr-cta"
            aria-label={`Get deal for ${deal.title} (opens in new tab)`}
            onClick={(e) => {
              if (!finalDealUrl || finalDealUrl === '#') e.preventDefault()
            }}
          >
            Get deal
            <span className="sr-only"> (opens in new tab)</span>
          </a>

          {/* Secondary Steam link if available on non-Steam stores */}
          {deal.steamUrl && resolvedStore !== 'Steam' && (
            <a
              href={deal.steamUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="wr-icon-btn deal-card__steam-link"
              title="View on Steam"
              aria-label={`View ${deal.title} on Steam`}
            >
              <SteamIcon size={14} />
            </a>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              actions.onToggleOwned()
            }}
            className={`wr-icon-btn ${actions.owned ? 'is-on' : ''}`}
            aria-pressed={Boolean(actions.owned)}
            aria-label={actions.owned ? `Remove ${deal.title} from owned` : `Mark ${deal.title} as owned`}
            title={actions.owned ? 'Owned in Library' : 'I own this'}
          >
            <CheckIcon />
          </button>
        </div>
      </div>
    </article>
  )
})

export default DealCard
