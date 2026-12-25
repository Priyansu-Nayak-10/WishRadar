import SafeImage from '../SafeImage'
import { StarIcon, CheckIcon } from '../icons'
import { titleKey } from '../../lib/wishlistAlerts'
import { POPULAR_STARTER_GAMES } from '../../lib/wishlistHelpers'

export default function WishlistEmptyState({
  safeGames = [],
  ownedGames = [],
  onNavigate,
  onAddGame,
}) {
  return (
    <div className="wl-empty">
      <div className="wl-empty__icon" aria-hidden="true">
        <StarIcon size={24} />
      </div>
      <h2>Your Wishlist is waiting for its next great game.</h2>
      <p>Track price drops, giveaways, and sale alerts across your favorite titles.</p>
      <div className="wl-empty__actions">
        <button type="button" className="wl-btn" onClick={() => onNavigate('deals')}>
          Browse Deals
        </button>
        <button
          type="button"
          className="wl-btn wl-btn--ghost"
          onClick={() => onNavigate('free')}
        >
          See Free Now
        </button>
      </div>

      <div className="wl-starter">
        <span className="wl-starter__kicker">QUICK START</span>
        <h3 className="wl-starter__title">Trending Games to Track</h3>
        <div className="wl-starter__grid">
          {POPULAR_STARTER_GAMES.map((item) => {
            const isSaved = safeGames.some((g) => titleKey(g.title) === titleKey(item.title))
            const isOwned =
              Array.isArray(ownedGames) &&
              ownedGames.some((g) => titleKey(g?.title || g?.name) === titleKey(item.title))
            return (
              <article key={item.title} className="wl-starter-card">
                <div className="wl-starter-card__media">
                  <SafeImage src={item.image} alt={item.title} fallbackText={item.title} />
                </div>
                <div className="wl-starter-card__body">
                  <h4 className="wl-starter-card__title" title={item.title}>
                    {item.title}
                  </h4>
                  <span className="wl-starter-card__meta">{item.genre}</span>
                  <button
                    type="button"
                    className={`wl-starter-card__btn ${isSaved ? 'is-added' : ''} ${isOwned ? 'is-owned' : ''}`}
                    onClick={() => !isSaved && !isOwned && onAddGame(item)}
                    disabled={isSaved || isOwned}
                    aria-label={
                      isOwned
                        ? `${item.title} is in your library`
                        : `Add ${item.title} to wishlist`
                    }
                    title={
                      isOwned
                        ? 'In Library (Owned)'
                        : isSaved
                          ? 'In Wishlist'
                          : 'Add to Wishlist'
                    }
                  >
                    {isOwned ? (
                      <>
                        <CheckIcon size={13} aria-hidden="true" />
                        <span>Owned</span>
                      </>
                    ) : isSaved ? (
                      <>
                        <CheckIcon size={13} aria-hidden="true" />
                        <span>Added</span>
                      </>
                    ) : (
                      <>
                        <span aria-hidden="true">+ </span>
                        <span>Add to Wishlist</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </div>
  )
}
