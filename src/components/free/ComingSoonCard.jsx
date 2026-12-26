import { memo, useMemo } from 'react'
import FullBleedCard from '../cards/FullBleedCard.jsx'
import TimeLeft from '../TimeLeft.jsx'
import { buildCardImageCandidates } from '../../lib/cardImages.js'
import { cleanTitle, formatStartsIn } from '../../lib/freeGames.js'
import { formatComingStartBadge } from '../../lib/freeNowHelpers.js'
import { CalendarIcon, ExternalLinkIcon, HeartIcon, StoreIcon } from '../icons'

const FREE_SKELETON_BOTTOM = (
  <>
    <div className="fn-skel-title lr-skeleton" />
    <div className="fn-skel-meta lr-skeleton" />
    <div className="fn-skel-price lr-skeleton" />
    <div className="fn-skel-cta lr-skeleton" />
  </>
)

const ComingSoonCard = memo(function ComingSoonCard({
  game,
  now,
  getGameActions,
  onGameOpen,
  loading = false,
}) {
  const title = game ? cleanTitle(game.title) : ''

  const candidates = useMemo(() => {
    if (!game) return []
    return buildCardImageCandidates({
      steamAppId: game.steamAppId,
      image: game.image || game.thumbnail,
    })
  }, [game])

  if (loading) {
    return (
      <FullBleedCard
        loading
        className="fn-fullbleed-card"
        skeletonBottom={FREE_SKELETON_BOTTOM}
      />
    )
  }
  if (!game) return null

  if (game.startDate) {
    const startMs = Date.parse(game.startDate)
    if (Number.isFinite(startMs) && startMs <= now) return null
  }

  const actions = getGameActions({
    title,
    platform: 'Epic Games',
    image: game.image,
    source: 'free-coming',
    sourceId: game.id,
  })

  const startBadge = formatComingStartBadge(game.startDate)
  const startsIn = formatStartsIn(game.startDate, now)
  const shortStartsIn =
    startsIn.replace(/^Starts in\s+/i, '') + (startsIn.startsWith('Starts in') ? ' left' : '')

  const epicUrl =
    game.slug && !/^[0-9a-f-]{30,}$/i.test(game.slug)
      ? `https://store.epicgames.com/p/${game.slug}`
      : `https://store.epicgames.com/browse?q=${encodeURIComponent(title)}`

  return (
    <FullBleedCard
      title={title}
      imageCandidates={candidates}
      imageResetKey={`${game.id || title}|${game.startDate || ''}`}
      className="fn-fullbleed-card"
      testId="free-coming-card"
      topRightCount={1}
      topLeft={
        <span
          className="wr-badge wr-badge--release"
          title={startBadge === 'TBA' ? 'Start date TBA' : `Starts ${startBadge}`}
        >
          {startBadge !== 'TBA' && <CalendarIcon size={12} aria-hidden="true" />}
          <span>{startBadge}</span>
        </span>
      }
      topRight={
        <button
          type="button"
          className={`wr-icon-btn wr-icon-btn--sm wr-icon-btn--round ${actions.wishlisted ? 'is-on' : ''} ${actions.owned ? 'is-owned' : ''}`}
          onClick={(e) => {
            e.stopPropagation()
            if (!actions.owned) actions.onToggleWishlist()
          }}
          disabled={actions.owned}
          aria-pressed={Boolean(actions.wishlisted)}
          aria-disabled={actions.owned}
          aria-label={
            actions.owned
              ? `${title} is in your library`
              : actions.wishlisted
                ? `Remove ${title} from wishlist`
                : `Add ${title} to wishlist`
          }
        >
          <HeartIcon size={15} />
        </button>
      }
    >
      <h3 className="wr-title fn-card__title" title={title}>
        <button
          type="button"
          className="wr-card-open-btn fn-card__title-btn"
          aria-label={`View details for ${title}`}
          onClick={(e) =>
            onGameOpen?.(
              {
                ...game,
                title,
                store: 'Epic Games',
                image: game.image,
                url: game.url,
                isComingSoon: true,
              },
              e.currentTarget
            )
          }
        >
          {title}
        </button>
      </h3>

      <div className="fn-card__meta">
        <span className="wr-store-chip">
          <StoreIcon store="Epic Games" size={13} />
          <span>Epic</span>
        </span>
        {game.startDate && (
          <TimeLeft
            variant="chip"
            tone="calm"
            endDate={game.startDate}
            label={shortStartsIn}
            now={now}
          />
        )}
      </div>

      <div className="fn-card__price-row">
        <strong className="wr-price-sale">Free soon</strong>
      </div>

      <div className="fn-actions" onClick={(e) => e.stopPropagation()}>
        <a
          href={epicUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="wr-cta"
          aria-label={`View ${title} on Epic (opens in new tab)`}
        >
          View on Epic
        </a>
        <a
          href={epicUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="wr-icon-btn"
          aria-label={`Open ${title} on Epic in new tab`}
        >
          <ExternalLinkIcon size={15} />
        </a>
      </div>
    </FullBleedCard>
  )
})

export default ComingSoonCard
