import { memo } from 'react'
import { getTitleFallbackStyle, useCardImage } from '../../lib/cardImages'

/**
 * FullBleedCard — reusable 2:3 portrait card with full-bleed artwork,
 * bottom-up dark navy shade, and fixed top-left / top-right / bottom slots.
 *
 * Props:
 * @param {string} title - Display title used for alt text, aria-label, and initials fallback.
 * @param {Array<{ src: string, source?: string }>} [imageCandidates=[]] - Ordered image priority list.
 * @param {string} [imageResetKey=''] - Key that resets the fallback index when item identity changes.
 * @param {React.ReactNode} [topLeft=null] - Slot for top-left badges (max 2, truncated before topRight).
 * @param {React.ReactNode} [topRight=null] - Slot for top-right action buttons (always above shade/badges).
 * @param {React.ReactNode} [children=null] - Bottom-anchored content rows.
 * @param {boolean} [loading=false] - Renders the 2:3 skeleton state with matching shade and slot structure.
 * @param {React.ReactNode} [skeletonBottom=null] - Optional custom skeleton rows for the bottom slot.
 * @param {string} [className=''] - Additional modifier classes for the root `<article>`.
 * @param {string} [testId] - Optional `data-testid` attribute.
 * @param {string} [ariaLabel] - Optional `aria-label` for the `<article>`.
 */
const FullBleedCard = memo(function FullBleedCard({
  title = 'Game',
  imageCandidates = [],
  imageResetKey = '',
  topLeft = null,
  topRight = null,
  topRightCount = 2,
  children = null,
  loading = false,
  skeletonTopLeft = null,
  skeletonBottom = null,
  className = '',
  testId,
  ariaLabel,
  onClick,
  onKeyDown,
  role,
  tabIndex,
}) {
  const { currentCandidate, handleImageError } = useCardImage(imageCandidates, imageResetKey)

  if (loading) {
    return (
      <article
        className={`wr-fullbleed-card wr-fullbleed-card--skeleton ${className}`.trim()}
        aria-hidden="true"
        data-testid={testId}
      >
        <div className="wr-fullbleed-card__media lr-skeleton" />
        <div className="wr-fullbleed-card__shade" aria-hidden="true" />
        {skeletonTopLeft && (
          <div className="wr-fullbleed-card__top-left">
            {skeletonTopLeft}
          </div>
        )}
        <div className="wr-fullbleed-card__bottom">
          {skeletonBottom}
        </div>
      </article>
    )
  }

  const fallback = getTitleFallbackStyle(title)

  return (
    <article
      className={`wr-fullbleed-card ${className}`.trim()}
      data-testid={testId}
      aria-label={ariaLabel}
      onClick={onClick}
      onKeyDown={onKeyDown}
      role={role}
      tabIndex={tabIndex}
    >
      <div className="wr-fullbleed-card__media">
        {currentCandidate ? (
          <img
            src={currentCandidate.src}
            alt={title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="wr-fullbleed-card__img"
            onError={handleImageError}
          />
        ) : (
          <div
            className="wr-fullbleed-card__fallback"
            style={{ backgroundColor: fallback.bg }}
            aria-hidden="true"
          >
            <span>{fallback.initials}</span>
          </div>
        )}
      </div>

      <div className="wr-fullbleed-card__shade" aria-hidden="true" />

      {topLeft && (
        <div
          className={`wr-fullbleed-card__top-left ${
            topRightCount === 0
              ? 'wr-fullbleed-card__top-left--full'
              : topRightCount <= 1
                ? 'wr-fullbleed-card__top-left--single'
                : ''
          }`.trim()}
        >
          {topLeft}
        </div>
      )}

      {topRight && (
        <div className="wr-fullbleed-card__top-right">
          {topRight}
        </div>
      )}

      <div className="wr-fullbleed-card__bottom">
        {children}
      </div>
    </article>
  )
})

export default FullBleedCard
