import { memo, useMemo } from 'react'
import FullBleedCard from '../cards/FullBleedCard.jsx'
import TimeLeft from '../TimeLeft.jsx'
import { buildCardImageCandidates } from '../../lib/cardImages.js'
import {
  cleanTitle,
  formatTimeLeft,
  formatWorthInr,
  normalizeStore,
} from '../../lib/freeGames.js'
import {
  getClaimSecondaryBadge,
  resolveClaimUrl,
} from '../../lib/freeNowHelpers.js'
import {
  ExternalLinkIcon,
  CheckIcon,
  HeartIcon,
  StoreIcon,
} from '../icons'

const FREE_SKELETON_BOTTOM = (
  <>
    <div className="fn-skel-title lr-skeleton" />
    <div className="fn-skel-meta lr-skeleton" />
    <div className="fn-skel-price lr-skeleton" />
    <div className="fn-skel-cta lr-skeleton" />
  </>
)

const FreeCard = memo(function FreeCard({
  game,
  now,
  fxRate,
  getGameActions,
  onGameOpen,
  loading = false,
}) {
  const rawTitle = game?.title || game?.name || 'Free Game'
  const title = game ? cleanTitle(rawTitle) || 'Free Game' : ''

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

  const store = normalizeStore(game)
  const timeLeft = formatTimeLeft(game.end_date || game.endDate, now)
  const secondaryBadge = getClaimSecondaryBadge(game)

  const actions = getGameActions({
    title,
    platform: game.platforms || 'PC',
    image: game.image || game.thumbnail,
    source: 'free',
    sourceId: game.id,
  })

  const claimUrl = resolveClaimUrl(game)
  const worthFormatted = formatWorthInr(game.worth || game.worthInr, fxRate)

  return (
    <FullBleedCard
      title={title}
      imageCandidates={candidates}
      imageResetKey={`${game.id || title}|${game.steamAppId || ''}`}
      className="fn-fullbleed-card"
      testId="free-card"
      topRightCount={2}
      topLeft={
        <span className="wr-badge wr-badge--free">{secondaryBadge || 'FREE'}</span>
      }
      topRight={
        <>
          <button
            type="button"
            className={`wr-icon-btn wr-icon-btn--sm wr-icon-btn--round ${actions.wishlisted ? 'is-on' : ''} ${actions.owned ? 'is-owned' : ''}`}
            aria-pressed={Boolean(actions.wishlisted)}
            aria-disabled={actions.owned}
            disabled={actions.owned}
            aria-label={
              actions.owned
                ? `${title} is in your library`
                : actions.wishlisted
                  ? `Remove ${title} from wishlist`
                  : `Add ${title} to wishlist`
            }
            title={
              actions.owned
                ? 'In library (owned)'
                : actions.wishlisted
                  ? 'In wishlist'
                  : 'Add to wishlist'
            }
            onClick={(e) => {
              e.stopPropagation()
              if (!actions.owned) actions.onToggleWishlist()
            }}
          >
            <HeartIcon size={15} />
          </button>
          <button
            type="button"
            className={`wr-icon-btn wr-icon-btn--sm wr-icon-btn--round ${actions.owned ? 'is-on' : ''}`}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              actions.onToggleOwned()
            }}
            aria-pressed={Boolean(actions.owned)}
            aria-label={actions.owned ? `Remove ${title} from owned` : `Mark ${title} as owned`}
            title={actions.owned ? 'Claimed / In your library' : 'I own this'}
          >
            <CheckIcon size={15} strokeWidth={2.4} />
          </button>
        </>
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
                store,
                image: game.image || game.thumbnail,
                url: game.open_giveaway_url || game.url,
                isFree: true,
              },
              e.currentTarget
            )
          }
        >
          {title}
        </button>
      </h3>

      <div className="fn-card__meta">
        <span className="wr-store-chip" title={store}>
          <StoreIcon store={store} size={13} />
          <span>{store}</span>
        </span>
        <TimeLeft
          variant="chip"
          endDate={game.end_date || game.endDate}
          label={timeLeft.text}
          now={now}
        />
      </div>

      <div className="fn-card__price-row">
        <strong className="wr-price-sale">Free</strong>
        {worthFormatted && <del className="wr-price-old">{worthFormatted}</del>}
      </div>

      <div className="fn-actions" onClick={(e) => e.stopPropagation()}>
        <a
          href={claimUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="wr-cta"
          aria-label={`Claim ${title} for free (opens in new tab)`}
        >
          Claim free
          <span className="sr-only"> (opens in new tab)</span>
        </a>
        <a
          href={claimUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="wr-icon-btn"
          aria-label={`Open ${title} giveaway in new tab`}
          title="Open giveaway"
        >
          <ExternalLinkIcon size={15} />
        </a>
      </div>
    </FullBleedCard>
  )
})

export default FreeCard
