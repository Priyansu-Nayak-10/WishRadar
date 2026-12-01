import { memo, useEffect, useMemo, useState } from 'react'
import TimeLeft from './TimeLeft'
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
  StoreIcon,
  SteamIcon,
} from './icons'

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

function buildDealImageCandidates(deal) {
  const list = []
  const appId = deal?.steamAppId
  if (appId && appId !== '0' && appId !== 'null') {
    list.push({
      src: `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`,
      isPortraitCandidate: true,
    })
  }
  if (deal?.image && typeof deal.image === 'string' && deal.image.trim()) {
    list.push({
      src: deal.image.trim(),
      isPortraitCandidate: false,
    })
  }
  if (appId && appId !== '0' && appId !== 'null') {
    list.push({
      src: `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`,
      isPortraitCandidate: false,
    })
  }
  return list
}

const DealCard = memo(function DealCard({
  deal,
  getGameActions,
  loading = false,
}) {
  const candidates = useMemo(() => (deal ? buildDealImageCandidates(deal) : []), [deal])
  const [candidateIdx, setCandidateIdx] = useState(0)
  const [isPortrait, setIsPortrait] = useState(false)

  useEffect(() => {
    setCandidateIdx(0)
    setIsPortrait(false)
  }, [deal?.itadId, deal?.image, deal?.steamAppId])

  if (loading) {
    return (
      <article className="deal-card-redesign deal-card-redesign--skeleton" aria-hidden="true">
        <div className="deal-card__media lr-skeleton" />
        <div className="deal-card__body">
          <div className="deal-card__skel-title lr-skeleton" />
          <div className="deal-card__skel-meta lr-skeleton" />
          <div className="deal-card__skel-price lr-skeleton" />
          <div className="deal-card__skel-cta lr-skeleton" />
        </div>
      </article>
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

  const currentCandidate = candidates[candidateIdx] || null
  const fallback = getTitleFallbackStyle(displayTitle)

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
      {/* Zone 1: Artwork */}
      <div className="deal-card__media">
        {currentCandidate ? (
          <>
            {!isPortrait && (
              <img
                src={currentCandidate.src}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="deal-card__image-backdrop"
              />
            )}
            <img
              src={currentCandidate.src}
              alt={displayTitle}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className={`deal-card__image ${isPortrait ? 'deal-card__image--portrait' : 'deal-card__image--contain'}`}
              onLoad={(e) => {
                const img = e.currentTarget
                setIsPortrait(img.naturalHeight > img.naturalWidth)
              }}
              onError={() => {
                setIsPortrait(false)
                setCandidateIdx((prev) => prev + 1)
              }}
            />
          </>
        ) : (
          <div
            className="deal-card__art-fallback"
            style={{ backgroundColor: fallback.bg }}
            aria-hidden="true"
          >
            <span>{fallback.initials}</span>
          </div>
        )}

        {/* Top-left: max 2 badges */}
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
                  {b.label}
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

        {/* Top-right: Pinned solid Wishlist & Owned buttons */}
        <div className="deal-card__top-actions">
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
        </div>
      </div>

      {/* Zone 2: Solid Info Panel */}
      <div className="deal-card__body">
        <h3 className="wr-title" title={deal.title}>
          {displayTitle}
        </h3>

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
              ★ {deal.reviewPercent}%
            </span>
          ) : deal.metacritic != null ? (
            <span className="wr-review-chip" title={`Metascore: ${deal.metacritic}/100`}>
              MC {deal.metacritic}
            </span>
          ) : null}
          {expiryLabel && (
            <span className="deal-card__time-slot">
              <TimeLeft endDate={deal.expiry} label={expiryLabel} />
            </span>
          )}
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
      </div>
    </article>
  )
})

export default DealCard
