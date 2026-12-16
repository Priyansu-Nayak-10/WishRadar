import { memo, useEffect, useMemo, useState } from 'react'
import PlatformIcons from './PlatformIcons'
import { getTitleFallbackStyle } from '../lib/cardImages'
import { formatDealPrice } from '../lib/dealsData'
import { formatIndiaStorePrice, getIndiaStoreMeta } from '../lib/indiaStores'
import { getOriginalRawgUrl } from '../lib/rawgImage'
import { HeartIcon, CheckIcon, StarIcon } from './icons'

function buildLandscapeCandidates({ steamAppId, image } = {}) {
  const list = []
  const seen = new Set()
  const pushUnique = (src) => {
    if (!src || typeof src !== 'string') return
    const trimmed = src.trim()
    if (!trimmed || seen.has(trimmed)) return
    seen.add(trimmed)
    list.push(trimmed)
  }

  const appId = steamAppId != null ? String(steamAppId).trim() : ''
  const hasValidSteamId = Boolean(
    appId && appId !== '0' && appId !== 'null' && appId !== 'undefined'
  )

  if (hasValidSteamId) {
    pushUnique(`https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`)
    pushUnique(`https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_hero.jpg`)
  }

  if (image && typeof image === 'string' && image.trim()) {
    const trimmed = image.trim()
    pushUnique(trimmed)
    const originalRawg = getOriginalRawgUrl(trimmed)
    if (originalRawg) pushUnique(originalRawg)
  }

  return list
}

const SearchResultCard = memo(function SearchResultCard({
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
    () => buildLandscapeCandidates({ steamAppId, image }),
    [steamAppId, image]
  )
  const resetKey = `${title}|${steamAppId || ''}|${image || ''}`
  const [candidateIdx, setCandidateIdx] = useState(0)

  useEffect(() => {
    setCandidateIdx(0)
  }, [resetKey])

  if (loading) {
    return (
      <article className="sr-card sr-card--skeleton" aria-hidden="true">
        <div className="sr-card__media sr-card__media--skeleton lr-skeleton" />
        <div className="sr-card__body">
          <div className="sr-card__skel-title lr-skeleton" />
          <div className="sr-card__skel-title sr-card__skel-title--short lr-skeleton" />
          <div className="sr-card__skel-meta lr-skeleton" />
          <div className="sr-card__footer">
            <div className="sr-card__skel-price lr-skeleton" />
            <div className="sr-card__skel-sub lr-skeleton" />
          </div>
        </div>
      </article>
    )
  }

  const activeSrc = candidates[candidateIdx] || null
  const { initials } = getTitleFallbackStyle(title)
  const ratingStr = rating != null && Number(rating) > 0 ? Number(rating).toFixed(1) : null
  const pState = priceInfo?.state || 'no_deal'
  const isApproximate = Boolean(
    priceInfo?.isApproximate ??
      getIndiaStoreMeta(priceInfo?.storeId, priceInfo?.store).isApproximate
  )
  const showDiscountBadge = !isApproximate && pState === 'sale' && Number(priceInfo.cut || 0) > 0
  const discountPct = showDiscountBadge ? Math.round(priceInfo.cut) : 0

  return (
    <article
      className="sr-card"
      data-testid="search-result-card"
    >
      <div className="sr-card__media">
        {activeSrc ? (
          <img
            src={activeSrc}
            alt={title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="sr-card__img"
            onError={() => setCandidateIdx((i) => i + 1)}
          />
        ) : (
          <div className="sr-card__fallback" aria-hidden="true">
            <span className="sr-card__ring sr-card__ring--lg" />
            <span className="sr-card__ring sr-card__ring--md" />
            <span className="sr-card__ring sr-card__ring--sm" />
            <div className="sr-card__monogram">
              <span>{initials}</span>
            </div>
            <span className="sr-card__fallback-label">
              {badge?.label || 'WishRadar'}
            </span>
          </div>
        )}

        <div className="sr-card__vignette" aria-hidden="true" />

        {(badge?.label || showDiscountBadge) && (
          <div className="sr-card__badges">
            {badge?.label && (
              <span
                className={`sr-card__badge sr-card__badge--${badge.tone || 'edition'}`}
                title={badge.label}
              >
                {badge.label}
              </span>
            )}
            {showDiscountBadge && (
              <span className="sr-card__discount-badge">-{discountPct}%</span>
            )}
          </div>
        )}

        <div className="sr-card__actions">
          <button
            type="button"
            className={`sr-card__action-btn sr-card__action-btn--wish ${wishlisted ? 'is-on' : ''} ${owned ? 'is-disabled' : ''}`}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              if (!owned) onToggleWishlist?.()
            }}
            disabled={owned}
            aria-pressed={Boolean(wishlisted)}
            aria-disabled={Boolean(owned)}
            aria-label={
              owned
                ? `${title} is in your library`
                : wishlisted
                  ? `Remove ${title} from wishlist`
                  : `Add ${title} to wishlist`
            }
            title={owned ? 'In Library (Owned)' : wishlisted ? 'In wishlist' : 'Add to wishlist'}
          >
            <HeartIcon size={15} />
          </button>

          <button
            type="button"
            className={`sr-card__action-btn sr-card__action-btn--own ${owned ? 'is-on' : ''}`}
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
      </div>

      <div className="sr-card__body">
        <div className="sr-card__info">
          <h3 className="sr-card__title" title={title}>
            <button
              type="button"
              className="wr-card-open-btn sr-card__title-btn"
              onClick={(e) => onOpen?.(e.currentTarget)}
              aria-label={`View details for ${title}`}
            >
              {title}
            </button>
          </h3>

          <div className="sr-card__meta">
            {year && <span className="sr-card__year">{year}</span>}
            {year && ratingStr && <span className="sr-card__dot" aria-hidden="true">•</span>}
            {ratingStr && (
              <span className="sr-card__rating">
                <StarIcon size={12} />
                <span>{ratingStr}</span>
              </span>
            )}
            {(year || ratingStr) && platforms?.length > 0 && (
              <span className="sr-card__dot" aria-hidden="true">•</span>
            )}
            {platforms?.length > 0 && (
              <div className="sr-card__platforms" aria-label="Platforms">
                <PlatformIcons platforms={platforms} size={13} maxIcons={3} />
              </div>
            )}
          </div>
        </div>

        <div className="sr-card__footer">
          {pState === 'sale' && (
            <>
              <div className="sr-card__price-row">
                {!isApproximate && <span className="sr-card__cut-pill">-{discountPct}%</span>}
                <strong className="sr-card__price-now">
                  {formatIndiaStorePrice(formatDealPrice(priceInfo.price), isApproximate)}
                </strong>
                {!isApproximate && priceInfo.regular > priceInfo.price && (
                  <del className="sr-card__price-was">{formatDealPrice(priceInfo.regular)}</del>
                )}
              </div>
              <div className="sr-card__store-row is-best">
                <span className="sr-card__store-label">
                  <span className="sr-card__status-dot is-best" aria-hidden="true" />
                  <span className="sr-card__store-text">{`Best price on ${priceInfo.store || 'Store'}`}</span>
                </span>
                <span className="sr-card__deal-cue" aria-hidden="true">Deal ↗</span>
              </div>
            </>
          )}

          {pState === 'full' && (
            <>
              <div className="sr-card__price-row">
                <strong className="sr-card__price-now">
                  {formatIndiaStorePrice(formatDealPrice(priceInfo.price), isApproximate)}
                </strong>
              </div>
              <div className="sr-card__store-row">
                <span className="sr-card__store-label">
                  <span className="sr-card__status-dot" aria-hidden="true" />
                  <span className="sr-card__store-text">{`${priceInfo.store || 'Store'} · full price`}</span>
                </span>
                <span className="sr-card__deal-cue" aria-hidden="true">Deal ↗</span>
              </div>
            </>
          )}

          {pState === 'no_deal' && (
            <>
              <div className="sr-card__price-row">
                <span className="sr-card__price-muted">No active deal</span>
              </div>
              <div className="sr-card__store-row">
                <span className="sr-card__store-label">
                  <span className="sr-card__status-dot" aria-hidden="true" />
                  <span className="sr-card__store-text">
                    {priceInfo.historyLow != null
                      ? `Lowest ever ${formatDealPrice(priceInfo.historyLow)}`
                      : 'Tracking price history'}
                  </span>
                </span>
                <span className="sr-card__deal-cue" aria-hidden="true">View ↗</span>
              </div>
            </>
          )}

          {pState === 'unreleased' && (
            <>
              <div className="sr-card__price-row">
                <span className="sr-card__price-unreleased">Unreleased</span>
              </div>
              <div className="sr-card__store-row">
                <span className="sr-card__store-label">
                  <span className="sr-card__status-dot is-soon" aria-hidden="true" />
                  <span className="sr-card__store-text">Wishlist to get notified</span>
                </span>
                <span className="sr-card__deal-cue" aria-hidden="true">Track ↗</span>
              </div>
            </>
          )}
        </div>
      </div>
    </article>
  )
})

export default SearchResultCard
