import { memo, useMemo } from 'react'
import '../styles/dealsPage.css'
import FullBleedCard from './cards/FullBleedCard'
import TimeLeft from './TimeLeft'
import { buildCardImageCandidates } from '../lib/cardImages'
import { mapDealToModalInput } from '../lib/modalInputs'
import {
  formatStoreName,
  formatShortStoreName,
  formatDealPrice,
  formatShortDealTime,
  formatDealTitle,
  selectDealBadges,
} from '../lib/dealsData'
import {
  FlameIcon,
  HeartIcon,
  CheckIcon,
  StarIcon,
  StoreIcon,
  SteamIcon,
} from './icons'

const DEAL_SKELETON_BOTTOM = (
  <>
    <div className="deal-card__skel-title lr-skeleton" />
    <div className="deal-card__skel-meta lr-skeleton" />
    <div className="deal-card__skel-price lr-skeleton" />
    <div className="deal-card__skel-cta lr-skeleton" />
  </>
)

const DealCard = memo(function DealCard({
  deal,
  getGameActions,
  onOpenGameDetail,
  loading = false,
}) {
  const candidates = useMemo(
    () => (deal ? buildCardImageCandidates({ steamAppId: deal.steamAppId, image: deal.image }) : []),
    [deal]
  )

  if (loading) {
    return (
      <FullBleedCard
        loading
        className="deal-card-redesign deal-card-redesign--skeleton"
        skeletonBottom={DEAL_SKELETON_BOTTOM}
      />
    )
  }

  if (!deal || !deal.itadId) return null

  const resolvedStore = formatStoreName(deal.shop?.name || 'PC Store')
  const shortStore = formatShortStoreName(deal.shop?.name || 'PC Store')
  const salePrice = Number(deal.price || 0)
  const regularPrice = Number(deal.regular || 0)
  const expiryLabel = formatShortDealTime(deal.expiry)
  const displayTitle = formatDealTitle(deal.title) || deal.title || 'Game'
  const finalDealUrl = deal.directUrl || deal.url || '#'
  const { badges, tooltip: badgesTooltip } = selectDealBadges(deal)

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

  const topLeftSlot = (
    <div className="deal-card__tags" title={badgesTooltip || undefined}>
      {badges.map((b) => {
        if (b.type === 'discount') {
          return (
            <span key="discount" className="wr-badge wr-badge--discount">
              {b.label}
            </span>
          )
        }
        if (b.type === 'record') {
          return (
            <span
              key="record"
              className="wr-badge wr-badge--record"
              title={badgesTooltip || 'Lowest ever'}
              aria-label="Lowest ever"
            >
              <FlameIcon gradient={false} size={12} />
              <span>{b.label}</span>
            </span>
          )
        }
        if (b.type === 'top-pick') {
          return (
            <span
              key="top-pick"
              className="wr-badge wr-badge--top-pick"
              title={badgesTooltip || 'Top Pick'}
            >
              <StarIcon size={12} aria-hidden="true" />
              <span>{b.label}</span>
            </span>
          )
        }
        if (b.type === 'tier') {
          return (
            <span
              key="tier"
              className={`wr-badge wr-badge--tier-${String(b.tier).toLowerCase()}`}
              title={badgesTooltip || `Tier: ${b.tier}`}
            >
              {b.label}
            </span>
          )
        }
        return (
          <span
            key="accent"
            className="wr-badge wr-badge--accent"
            title={badgesTooltip || b.label}
          >
            {b.label}
          </span>
        )
      })}
    </div>
  )

  const topRightSlot = (
    <>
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
        aria-disabled={Boolean(actions.owned)}
        aria-label={actions.owned ? `${deal.title} is in your library` : actions.wishlisted ? `Remove ${deal.title} from wishlist` : `Add ${deal.title} to wishlist`}
        title={actions.owned ? 'In Library (Owned)' : actions.wishlisted ? 'In Wishlist' : 'Add to Wishlist'}
      >
        <HeartIcon size={15} />
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          actions.onToggleOwned()
        }}
        className={`wr-icon-btn wr-icon-btn--round wr-icon-btn--sm ${actions.owned ? 'is-on' : ''}`}
        aria-pressed={Boolean(actions.owned)}
        aria-label={actions.owned ? `Remove ${deal.title} from owned` : `Mark ${deal.title} as owned`}
        title={actions.owned ? 'Owned in Library' : 'I own this'}
      >
        <CheckIcon size={15} strokeWidth={2.4} />
      </button>
    </>
  )

  return (
    <FullBleedCard
      title={displayTitle}
      imageCandidates={candidates}
      imageResetKey={`${deal.itadId}|${deal.steamAppId || ''}|${deal.image || ''}`}
      topLeft={topLeftSlot}
      topRight={topRightSlot}
      className="deal-card-redesign"
      testId="deal-card"
    >
      {/* Row D: Title, max 2 lines, grows upward */}
      <h3 className="wr-title deal-card__title" title={deal.title}>
        <button
          type="button"
          className="wr-card-open-btn"
          onClick={(e) => onOpenGameDetail?.(mapDealToModalInput(deal), e.currentTarget)}
          aria-label={`View details for ${deal.title || displayTitle}`}
        >
          {displayTitle}
        </button>
      </h3>

      {/* Row C: Single non-wrapping meta line, fixed height */}
      <div className="deal-card__meta-row">
        <span className="wr-store-chip" title={resolvedStore}>
          <StoreIcon store={resolvedStore} size={13} />
          <span>{shortStore}</span>
        </span>
        {deal.reviewPercent != null ? (
          <span
            className="wr-review-chip"
            title={deal.reviewCount ? `${deal.reviewCount.toLocaleString()} Steam reviews (${deal.reviewPercent}% positive)` : `${deal.reviewPercent}% positive`}
          >
            <StarIcon size={12} aria-hidden="true" />
            <span>{deal.reviewPercent}%</span>
          </span>
        ) : deal.metacritic != null ? (
          <span className="wr-review-chip" title={`Metascore: ${deal.metacritic}/100`}>
            MC {deal.metacritic}
          </span>
        ) : null}
        {expiryLabel && (
          <span className="deal-card__time-slot">
            <TimeLeft endDate={deal.expiry} label={expiryLabel} variant="chip" />
          </span>
        )}
      </div>

      {/* Row B: Price row, fixed height */}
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

      {/* Row A: CTA + optional Steam icon, fixed height */}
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
      </div>
    </FullBleedCard>
  )
})

export default DealCard
