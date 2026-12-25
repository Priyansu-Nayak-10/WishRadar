import { getTitleFallbackStyle, useCardImage } from '../../lib/cardImages'

export default function DealArtwork({
  title,
  candidates,
  resetKey,
  className = 'dl-card__img',
  priority = false,
}) {
  const { currentCandidate, handleImageError } = useCardImage(candidates, resetKey)
  const fallback = getTitleFallbackStyle(title)

  return currentCandidate ? (
    <img
      src={currentCandidate.src}
      alt={title}
      width={460}
      height={215}
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      fetchPriority={priority ? 'high' : undefined}
      referrerPolicy="no-referrer"
      className={className}
      onError={handleImageError}
    />
  ) : (
    <div
      className="dl-card__fallback"
      style={{ backgroundColor: fallback.bg }}
      aria-hidden="true"
    >
      <span>{fallback.initials}</span>
    </div>
  )
}
