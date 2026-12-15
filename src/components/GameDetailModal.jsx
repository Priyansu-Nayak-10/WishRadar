import { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import SafeImage from './SafeImage'
import { SkeletonBlock } from './Skeleton'
import { rawgImage } from '../lib/rawgImage'
import TimeLeft from './TimeLeft'
import PlatformIcons from './PlatformIcons'
import {
  CloseIcon,
  HeartIcon,
  CheckIcon,
  ExternalLinkIcon,
  FlameIcon,
  StarIcon,
  InfoIcon,
  AlertTriangleIcon,
} from './icons'
import { resolveGameOffer, fetchLiveItadPrice } from '../lib/gameOffer'
import { fetchGamePriceHistory, isValidItadUuid } from '../lib/priceHistory'
import PriceHistorySection from './PriceHistorySection'
import { fetchItadSearch } from '../lib/discoverApi'
import { extractBaseTitle } from '../lib/itadSearch'
import { titleKey } from '../lib/wishlistAlerts'
import { formatTimeLeft } from '../lib/freeGames'
import { formatDealExpiry, formatDealPrice } from '../lib/dealsData'

export default function GameDetailModal({
  game,
  onClose,
  triggerRef,
  getGameActions,
  sources = {},
}) {
  const dialogRef = useRef(null)
  const closeBtnRef = useRef(null)

  const [activeGame, setActiveGame] = useState(game)
  const [priceHistory, setPriceHistory] = useState(null)
  const [priceHistoryLoading, setPriceHistoryLoading] = useState(false)
  const [priceHistoryError, setPriceHistoryError] = useState(null)
  const [historyRetryCount, setHistoryRetryCount] = useState(0)

  useEffect(() => {
    setActiveGame(game)
    setLivePrice(null)
    setLivePriceError(null)
    setPriceHistory(null)
    setPriceHistoryError(null)
  }, [game])

  const [livePrice, setLivePrice] = useState(null)
  const [livePriceLoading, setLivePriceLoading] = useState(false)
  const [livePriceError, setLivePriceError] = useState(null)
  const [otherEditions, setOtherEditions] = useState([])
  const [editionsLoading, setEditionsLoading] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  const [closing, setClosing] = useState(false)
  const closeTimerRef = useRef(null)

  const requestClose = useCallback(() => {
    if (closing) return
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      onClose()
      return
    }
    setClosing(true)
    closeTimerRef.current = window.setTimeout(() => {
      onClose()
    }, 140)
  }, [closing, onClose])

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current)
      }
    }
  }, [])

  // 1. Resolve offer with available synchronous sources + ITAD live prices
  const offer = useMemo(() => {
    try {
      return resolveGameOffer(activeGame, {
        ...sources,
        livePrice,
        fetchError: livePriceError,
      })
    } catch {
      return {
        type: 'error',
        message: 'Price details unavailable',
      }
    }
  }, [activeGame, sources, livePrice, livePriceError])

  // 2. Fetch live ITAD per-store prices whenever activeGame lacks full ITAD stores
  useEffect(() => {
    if (!activeGame) return
    const rawTitle = activeGame.name || activeGame.title || ''
    if (!rawTitle && !activeGame.itadId) return

    const hasPreloadedStores =
      Array.isArray(activeGame.stores) &&
      typeof activeGame.stores[0]?.store === 'string' &&
      typeof activeGame.stores[0]?.price === 'number'
    if (hasPreloadedStores) {
      setLivePriceLoading(false)
      return
    }

    let quickCheck = { type: 'none' }
    try {
      quickCheck = resolveGameOffer(activeGame, sources)
    } catch {
      quickCheck = { type: 'none' }
    }
    if (
      quickCheck.type === 'console' ||
      quickCheck.type === 'free_now' ||
      quickCheck.type === 'always_free'
    ) {
      setLivePriceLoading(false)
      return
    }

    let cancelled = false
    const controller = new AbortController()

    async function loadLivePrice() {
      setLivePriceLoading(true)
      setLivePriceError(null)
      try {
        const deal = await fetchLiveItadPrice(activeGame, controller.signal)
        if (!cancelled) {
          setLivePrice(deal)
          setLivePriceLoading(false)
        }
      } catch (err) {
        if (!cancelled && err.name !== 'AbortError') {
          setLivePriceError(err.message || 'Price lookup failed')
          setLivePriceLoading(false)
        }
      }
    }

    loadLivePrice()

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [activeGame, sources, retryCount])

  // 3. Fetch related editions & bundles sharing the base title
  useEffect(() => {
    if (!activeGame) return
    const rawTitle = activeGame.name || activeGame.title || ''
    const baseTitle = extractBaseTitle(rawTitle)
    if (!baseTitle || baseTitle.length < 3) {
      setOtherEditions([])
      return
    }

    let cancelled = false
    const controller = new AbortController()
    const currentId = activeGame.itadId || activeGame.id || null
    const currentKey = titleKey(rawTitle)
    const baseKey = titleKey(baseTitle)

    setEditionsLoading(true)
    fetchItadSearch(baseTitle, { limit: 15, signal: controller.signal })
      .then((results) => {
        if (cancelled) return
        const filtered = (Array.isArray(results) ? results : [])
          .filter((item) => {
            if (!item || !item.itadId) return false
            if (currentId && item.itadId === currentId) return false
            const itemKey = titleKey(item.title)
            if (!itemKey || itemKey === currentKey) return false
            return itemKey.startsWith(baseKey) || itemKey.includes(baseKey)
          })
          .slice(0, 6)
        setOtherEditions(filtered)
        setEditionsLoading(false)
      })
      .catch(() => {
        if (!cancelled) {
          setOtherEditions([])
          setEditionsLoading(false)
        }
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [activeGame])

  const resolvedItadId = activeGame?.itadId || livePrice?.itadId || null
  const showPriceHistory = Boolean(
    activeGame &&
    offer.type !== 'console' &&
    offer.type !== 'always_free'
  )

  // 3b. Load 12-month price history asynchronously after popup & ITAD ID resolve
  useEffect(() => {
    if (!showPriceHistory) {
      setPriceHistory(null)
      setPriceHistoryLoading(false)
      setPriceHistoryError(null)
      return
    }
    if (!isValidItadUuid(resolvedItadId)) {
      setPriceHistory(null)
      setPriceHistoryLoading(livePriceLoading)
      setPriceHistoryError(null)
      return
    }

    let cancelled = false
    const controller = new AbortController()
    setPriceHistoryLoading(true)
    setPriceHistoryError(null)

    fetchGamePriceHistory(resolvedItadId, controller.signal)
      .then((data) => {
        if (!cancelled) {
          setPriceHistory(data)
          setPriceHistoryLoading(false)
        }
      })
      .catch((err) => {
        if (!cancelled && err?.name !== 'AbortError') {
          setPriceHistoryError("Couldn't load price history right now.")
          setPriceHistoryLoading(false)
        }
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [showPriceHistory, resolvedItadId, livePriceLoading, historyRetryCount])

  // 4. Per-store price list from ITAD (sorted lowest price first)
  const storePrices = useMemo(() => {
    if (Array.isArray(livePrice?.stores) && livePrice.stores.length > 0) {
      return livePrice.stores
    }
    if (Array.isArray(activeGame?.stores) && activeGame.stores[0]?.store) {
      return activeGame.stores
    }
    if (Array.isArray(offer?.stores) && offer.stores.length > 0) {
      return offer.stores
    }
    return []
  }, [livePrice, activeGame, offer])

  // 5. Game actions (Wishlist and Owned state)
  const actions = useMemo(() => {
    if (getGameActions && activeGame) {
      return getGameActions(activeGame)
    }
    return {
      owned: false,
      wishlisted: false,
      onToggleOwned: () => {},
      onToggleWishlist: () => {},
    }
  }, [getGameActions, activeGame])

  // 6. Keyboard handling (Escape to close, Focus Trap)
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        requestClose()
        return
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
        if (focusable.length === 0) return

        const firstElement = focusable[0]
        const lastElement = focusable[focusable.length - 1]

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault()
            lastElement.focus()
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault()
            firstElement.focus()
          }
        }
      }
    },
    [requestClose]
  )

  // 7. Body scroll lock and focus management on mount/unmount
  useEffect(() => {
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    // Focus close button on open
    if (closeBtnRef.current) {
      closeBtnRef.current.focus()
    }

    // Browser back button close integration
    const handlePopState = () => {
      requestClose()
    }
    const triggerNode = triggerRef?.current
    window.history.pushState({ modal: 'game-detail' }, '')
    window.addEventListener('popstate', handlePopState)

    return () => {
      document.body.style.overflow = originalOverflow
      window.removeEventListener('popstate', handlePopState)

      // Return focus to trigger without scrolling
      if (triggerNode) {
        triggerNode.focus({ preventScroll: true })
      }
    }
  }, [onClose, triggerRef])

  if (!activeGame) return null

  const title = activeGame.name || activeGame.title || 'Game Details'
  const releaseYear = activeGame.released ? activeGame.released.slice(0, 4) : ''
  const rating = Number(activeGame.rating) > 0 ? Number(activeGame.rating).toFixed(1) : null
  const rawgUrl = activeGame.rawgId
    ? `https://rawg.io/games/${activeGame.rawgId}`
    : activeGame.slug
      ? `https://rawg.io/games/${activeGame.slug}`
      : `https://rawg.io/games/${activeGame.id}`

  const hasPlatforms = Array.isArray(activeGame.platforms) && activeGame.platforms.length > 0
  const isDealOrPrice = offer.type === 'deal' || offer.type === 'price'
  const isFree = offer.type === 'free_now' || offer.type === 'always_free'
  const ctaLabel =
    offer.type === 'free_now'
      ? 'Claim now'
      : offer.ctaText || (offer.store ? `Get deal on ${offer.store}` : 'Get deal')

  return (
    <div
      className={`game-modal-backdrop ${closing ? 'is-closing' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
      role="presentation"
    >
      <div
        ref={dialogRef}
        className={`game-modal-dialog ${closing ? 'is-closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-detail-title"
        onKeyDown={handleKeyDown}
      >
        {/* 1. Header Art with Top-Right Controls */}
        <div className="game-modal-art">
          <SafeImage
            steamAppID={activeGame.steamAppId}
            src={rawgImage(activeGame.background_image || activeGame.image, 640)}
            alt={title}
            className="game-modal-art__img"
            fallbackText={title.slice(0, 1)}
          />

          <div className="game-modal-art-actions">
            <button
              type="button"
              className={`wr-icon-btn wr-icon-btn--round ${actions.wishlisted ? 'is-on' : ''} ${actions.owned ? 'is-owned' : ''}`}
              onClick={(e) => {
                e.stopPropagation()
                if (!actions.owned) actions.onToggleWishlist()
              }}
              disabled={actions.owned}
              aria-pressed={actions.wishlisted}
              aria-disabled={actions.owned}
              aria-label={actions.owned ? `${title} is in your library` : actions.wishlisted ? `Remove ${title} from wishlist` : `Add ${title} to wishlist`}
              title={actions.owned ? 'In Library (Owned)' : actions.wishlisted ? 'Saved to Wishlist' : 'Add to Wishlist'}
            >
              <HeartIcon size={18} />
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              className="wr-icon-btn wr-icon-btn--round"
              onClick={requestClose}
              aria-label="Close"
            >
              <CloseIcon size={18} />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="game-modal-body">
          {/* 2. Title, Year, Rating, Platforms */}
          <div className="game-modal-header">
            <h2 id="game-detail-title" className="wr-heading">
              {title}
            </h2>

            {(releaseYear || rating || hasPlatforms) && (
              <div className="game-modal-meta">
                {releaseYear && <span className="game-modal-year">{releaseYear}</span>}
                {releaseYear && (rating || hasPlatforms) && (
                  <span className="game-modal-sep" aria-hidden="true">&middot;</span>
                )}
                {rating && (
                  <span className="game-modal-rating" title={`Rating: ${rating}/5`}>
                    <StarIcon size={14} className="game-modal-rating-star" />
                    <span>{rating}</span>
                  </span>
                )}
                {rating && hasPlatforms && (
                  <span className="game-modal-sep" aria-hidden="true">&middot;</span>
                )}
                {hasPlatforms && (
                  <div className="game-modal-platforms" aria-label="Platforms">
                    <PlatformIcons platforms={activeGame.platforms} size={16} />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Per-Store Prices from ITAD */}
          {(livePriceLoading || storePrices.length > 0) && (
            <div className="game-modal-stores" aria-label="Store prices">
              <span className="game-modal-stores-label">
                {storePrices.length > 1 ? `Compare ${storePrices.length} stores` : 'Available on'}
              </span>
              {livePriceLoading && storePrices.length === 0 ? (
                <div className="game-modal-chips-row" aria-busy="true">
                  {[0, 1, 2].map((i) => (
                    <SkeletonBlock
                      key={i}
                      as="span"
                      width="112px"
                      height="32px"
                      radius="10px"
                      style={{ display: 'inline-block' }}
                    />
                  ))}
                </div>
              ) : (
                <div className="game-modal-store-list" role="list">
                  {storePrices.map((s) => (
                    <a
                      key={`${s.storeId || s.store}`}
                      href={s.url || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      role="listitem"
                      className={`game-modal-store-row ${s.isBest ? 'is-best' : ''}`}
                      onClick={(e) => {
                        if (!s.url) e.preventDefault()
                      }}
                    >
                      <span className="game-modal-store-row__name">
                        {s.store}
                        {s.isBest && (
                          <span className="wr-badge wr-badge--best-price">Best</span>
                        )}
                      </span>
                      <span className="game-modal-store-row__pricing">
                        {s.cut > 0 && (
                          <span className="wr-badge wr-badge--discount">-{s.cut}%</span>
                        )}
                        <strong className="game-modal-store-row__price">{s.formattedPrice}</strong>
                        {s.formattedRegular && (
                          <del className="wr-price-old">{s.formattedRegular}</del>
                        )}
                        <ExternalLinkIcon size={12} aria-hidden="true" />
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. Price Panel */}
          <div className="game-modal-price-block">
            {livePriceLoading ? (
              <SkeletonBlock
                className="game-modal-price-skeleton"
                height="42px"
                radius="10px"
                aria-busy="true"
                aria-label="Loading price"
              />
            ) : offer.type === 'console' ? (
              <p className="game-modal-notice-text">
                <InfoIcon size={16} />
                <span>{offer.message}</span>
              </p>
            ) : offer.type === 'error' ? (
              <>
                <p className="game-modal-notice-text game-modal-notice-text--error">
                  <AlertTriangleIcon size={16} />
                  <span>{offer.message}</span>
                </p>
                <button
                  type="button"
                  className="wr-chip game-modal-retry-btn"
                  onClick={() => setRetryCount((c) => c + 1)}
                >
                  Retry
                </button>
              </>
            ) : isDealOrPrice ? (
              <>
                <div className="game-modal-price-left">
                  {(offer.discount > 0 || offer.isLowestEver) && (
                    <div className="game-modal-price-badges">
                      {offer.discount > 0 && (
                        <span className="wr-badge wr-badge--discount">
                          -{offer.discount}%
                        </span>
                      )}
                      {offer.isLowestEver && (
                        <span className="wr-badge wr-badge--record" title="Lowest recorded price in India">
                          <FlameIcon gradient={false} size={13} /> Lowest ever
                        </span>
                      )}
                    </div>
                  )}
                  <div className="game-modal-price-values">
                    <b className="wr-price-sale">{offer.formattedPrice}</b>
                    {offer.formattedRegular && offer.discount > 0 && (
                      <s className="wr-price-old">{offer.formattedRegular}</s>
                    )}
                  </div>
                </div>
                {(offer.store || offer.expiry) && (
                  <div className="game-modal-price-right">
                    {offer.store && <span className="wr-store-chip">{offer.store}</span>}
                    {offer.expiry && (
                      <TimeLeft
                        endDate={offer.expiry}
                        label={formatDealExpiry(offer.expiry) || 'Ending soon'}
                      />
                    )}
                  </div>
                )}
              </>
            ) : isFree ? (
              <>
                <div className="game-modal-price-left">
                  <div className="game-modal-price-values">
                    <span className="game-modal-free-label">Free</span>
                    {offer.formattedRegular && (
                      <s className="wr-price-old">{offer.formattedRegular}</s>
                    )}
                  </div>
                </div>
                {(offer.store || offer.endDate) && (
                  <div className="game-modal-price-right">
                    {offer.store && <span className="wr-store-chip">{offer.store}</span>}
                    {offer.endDate && (
                      <TimeLeft
                        endDate={offer.endDate}
                        label={formatTimeLeft(offer.endDate)?.text || 'Ending soon'}
                      />
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="game-modal-no-deal">
                <p className="game-modal-notice-text">
                  <InfoIcon size={16} />
                  <span>No active deals right now</span>
                </p>
                {offer.formattedHistoryLow && (
                  <p className="game-modal-history-low">
                    Lowest price ever: <strong>{offer.formattedHistoryLow}</strong>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 5. Primary CTA and Owned Toggle */}
          <div className="game-modal-actions">
            {offer.ctaUrl ? (
              <a
                href={offer.ctaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="wr-cta"
              >
                {ctaLabel} <ExternalLinkIcon size={16} />
              </a>
            ) : (
              <span className="wr-cta wr-cta--disabled" aria-disabled="true">
                No active deal link
              </span>
            )}

            <button
              type="button"
              className={`wr-cta wr-cta--secondary game-modal-owned-btn ${
                actions.owned ? 'is-on' : ''
              }`}
              onClick={actions.onToggleOwned}
              aria-pressed={actions.owned}
            >
              <CheckIcon size={16} /> {actions.owned ? 'Owned' : 'I own this'}
            </button>
          </div>

          {showPriceHistory && (
            <PriceHistorySection
              loading={priceHistoryLoading}
              error={priceHistoryError}
              history={priceHistory}
              currentPrice={isDealOrPrice ? offer.price : null}
              unmatched={!livePriceLoading && !isValidItadUuid(resolvedItadId)}
              onRetry={() => setHistoryRetryCount((c) => c + 1)}
            />
          )}

          {/* 6. Other Editions & Bundles */}
          {!editionsLoading && otherEditions.length > 0 && (
            <div className="game-modal-editions" aria-label="Other editions and bundles">
              <span className="game-modal-stores-label">Other editions &amp; bundles</span>
              <div className="game-modal-editions-list">
                {otherEditions.map((ed) => (
                  <button
                    key={ed.itadId}
                    type="button"
                    className="game-modal-edition-btn"
                    onClick={() => {
                      setActiveGame(ed)
                      setLivePrice(null)
                      setLivePriceError(null)
                    }}
                  >
                    <span className="game-modal-edition-btn__title">
                      {ed.title}
                      {ed.editionLabel && ed.editionLabel !== 'Base Game' && (
                        <span className={`wr-badge wr-badge--edition-${ed.editionTone || 'edition'}`}>
                          {ed.editionLabel}
                        </span>
                      )}
                    </span>
                    <span className="game-modal-edition-btn__price">
                      {ed.bestPrice ? (
                        <>
                          {ed.bestPrice.cut > 0 && (
                            <span className="wr-badge wr-badge--discount">-{ed.bestPrice.cut}%</span>
                          )}
                          <strong>{formatDealPrice(ed.bestPrice.price)}</strong>
                        </>
                      ) : (
                        <span className="game-modal-edition-btn__none">No deal</span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 6. RAWG Attribution */}
          <footer className="game-modal-footer">
            <a
              href={rawgUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="game-modal-rawg-link"
            >
              Data from RAWG <ExternalLinkIcon size={14} />
            </a>
          </footer>
        </div>
      </div>
    </div>
  )
}
