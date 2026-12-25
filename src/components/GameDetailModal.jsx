import { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import '../styles/gameDetailModal.css'
import SafeImage from './SafeImage'
import { SkeletonBlock } from './Skeleton'
import { rawgImage } from '../lib/rawgImage'
import PlatformIcons from './PlatformIcons'
import {
  CloseIcon,
  HeartIcon,
  CheckIcon,
  ExternalLinkIcon,
  StarIcon,
  InfoIcon,
  AlertTriangleIcon,
} from './icons'
import { resolveGameOffer, fetchLiveItadPrice } from '../lib/gameOffer'
import { fetchGamePriceHistory, isValidItadUuid } from '../lib/priceHistory'
import PriceHistorySection from './PriceHistorySection'
import CustomSelect from './CustomSelect'
import { fetchItadSearch } from '../lib/discoverApi'
import { useNow } from '../lib/nowStore'
import { extractBaseTitle } from '../lib/itadSearch'
import { titleKey } from '../lib/wishlistAlerts'
import { formatTimeLeft } from '../lib/freeGames'
import { formatDealExpiry, formatDealPrice } from '../lib/dealsData'
import {
  APPROXIMATE_PRICE_NOTE,
  formatIndiaStorePrice,
  getIndiaStoreMeta,
} from '../lib/indiaStores'

const VISIBLE_STORES_CAP = 8

const STORE_SORT_OPTIONS = [
  { label: 'Lowest price first', value: 'price-asc' },
  { label: 'Highest discount', value: 'discount-desc' },
  { label: 'Store A–Z', value: 'name-asc' },
]

function getStoreMonogram(storeName = '') {
  const clean = String(storeName || '').trim()
  if (!clean) return 'ST'
  const words = clean.split(/[\s-]+/).filter(Boolean)
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase()
  }
  return clean.slice(0, 2).toUpperCase()
}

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
  const [showAllStores, setShowAllStores] = useState(false)
  const [storeSort, setStoreSort] = useState('price-asc')
  const [livePrice, setLivePrice] = useState(null)
  const [livePriceLoading, setLivePriceLoading] = useState(false)
  const [livePriceError, setLivePriceError] = useState(null)

  const [prevGameProp, setPrevGameProp] = useState(game)
  if (prevGameProp !== game) {
    setPrevGameProp(game)
    setActiveGame(game)
    setLivePrice(null)
    setLivePriceError(null)
    setLivePriceLoading(false)
    setPriceHistory(null)
    setPriceHistoryError(null)
    setPriceHistoryLoading(false)
    setShowAllStores(false)
    setStoreSort('price-asc')
  }

  const [otherEditions, setOtherEditions] = useState([])
  const [editionsLoading, setEditionsLoading] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  const [closing, setClosing] = useState(false)
  const closeTimerRef = useRef(null)
  const requestCloseRef = useRef(null)

  const requestClose = useCallback(() => {
    if (closing) return
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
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
    requestCloseRef.current = requestClose
  }, [requestClose])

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

  const nowMs = useNow()
  const isComingSoon = Boolean(
    activeGame?.isComingSoon ||
    (activeGame?.startDate &&
      Number.isFinite(Date.parse(activeGame.startDate)) &&
      Date.parse(activeGame.startDate) > nowMs) ||
    (activeGame?.released &&
      Number.isFinite(Date.parse(activeGame.released)) &&
      Date.parse(activeGame.released) > nowMs)
  )
  const resolvedItadId = activeGame?.itadId || livePrice?.itadId || null
  const showPriceHistory = Boolean(
    activeGame &&
    offer.type !== 'console' &&
    offer.type !== 'always_free' &&
    !activeGame?.isAlwaysFree &&
    !(isComingSoon && offer.type !== 'deal' && offer.type !== 'price')
  )

  // 3b. Load 12-month price history asynchronously after popup & ITAD ID resolve
  useEffect(() => {
    if (!showPriceHistory) {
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

  // 4. Per-store price list from ITAD (allowlisted stores only, sorted lowest price first)
  const storePrices = useMemo(() => {
    let raw = []
    if (Array.isArray(livePrice?.stores) && livePrice.stores.length > 0) {
      raw = livePrice.stores
    } else if (Array.isArray(activeGame?.stores) && activeGame.stores[0]?.store) {
      raw = activeGame.stores
    } else if (Array.isArray(offer?.stores) && offer.stores.length > 0) {
      raw = offer.stores
    }
    if (raw.length === 0) return []

    const filtered = []
    for (const item of raw) {
      if (!item) continue
      const meta = getIndiaStoreMeta(item.storeId, item.store)
      if (!meta.allowlisted) continue
      const isApprox = Boolean(item.isApproximate ?? meta.isApproximate)
      const priceNum = Number(item.price)
      const formattedPrice =
        item.formattedPrice && (!isApprox || String(item.formattedPrice).startsWith('≈'))
          ? item.formattedPrice
          : formatIndiaStorePrice(formatDealPrice(priceNum), isApprox)
      const formattedRegular = isApprox
        ? null
        : (item.formattedRegular ?? (Number(item.regular) > priceNum ? formatDealPrice(item.regular) : null))
      filtered.push({
        ...item,
        tier: item.tier ?? meta.tier,
        bestEligible: item.bestEligible ?? meta.bestEligible,
        isApproximate: isApprox,
        formattedPrice,
        formattedRegular,
        isBest: false,
      })
    }

    const bestEntry = filtered.find((s) => s.bestEligible)
    if (bestEntry) bestEntry.isBest = true
    return filtered
  }, [livePrice, activeGame, offer])

  const hasApproximateStore = useMemo(
    () => storePrices.some((s) => s.isApproximate),
    [storePrices]
  )

  const maxStorePrice = useMemo(() => {
    let max = 0
    for (const s of storePrices) {
      const p = Number(s?.price)
      if (Number.isFinite(p) && p > max) max = p
    }
    return max || 1
  }, [storePrices])

  const sortedStorePrices = useMemo(() => {
    const list = [...storePrices]
    if (storeSort === 'discount-desc') {
      list.sort((a, b) => (Number(b?.cut || 0) - Number(a?.cut || 0)) || (Number(a?.price || 0) - Number(b?.price || 0)))
    } else if (storeSort === 'name-asc') {
      list.sort((a, b) => String(a?.store || '').localeCompare(String(b?.store || '')))
    }
    return list
  }, [storePrices, storeSort])

  const onSaleStoreCount = useMemo(
    () => storePrices.filter((s) => !s.isApproximate && Number(s?.cut || 0) > 0).length,
    [storePrices]
  )

  const visibleStores = showAllStores
    ? sortedStorePrices
    : sortedStorePrices.slice(0, VISIBLE_STORES_CAP)
  const hiddenStoresCount = Math.max(0, sortedStorePrices.length - VISIBLE_STORES_CAP)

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

    if (closeBtnRef.current) {
      closeBtnRef.current.focus()
    }

    const handlePopState = () => {
      requestCloseRef.current?.()
    }
    const triggerNode = triggerRef?.current
    window.history.pushState({ modal: 'game-detail' }, '')
    window.addEventListener('popstate', handlePopState)

    return () => {
      document.body.style.overflow = originalOverflow
      window.removeEventListener('popstate', handlePopState)

      if (triggerNode) {
        triggerNode.focus({ preventScroll: true })
      }
    }
  }, [onClose, triggerRef])

  if (!activeGame) return null

  const title = activeGame.name || activeGame.title || 'Game Details'
  const releaseYear = activeGame.released ? activeGame.released.slice(0, 4) : ''
  const rating = Number(activeGame.rating) > 0 ? Number(activeGame.rating).toFixed(1) : null
  const primaryGenre = Array.isArray(activeGame.genres)
    ? activeGame.genres[0]?.name || activeGame.genres[0]
    : typeof activeGame.genre === 'string'
      ? activeGame.genre.split('/')[0]?.trim()
      : null
  const rawgUrl = activeGame.rawgId
    ? `https://rawg.io/games/${activeGame.rawgId}`
    : activeGame.slug
      ? `https://rawg.io/games/${activeGame.slug}`
      : `https://rawg.io/games/${activeGame.id}`

  const hasPlatforms = Array.isArray(activeGame.platforms) && activeGame.platforms.length > 0
  const isDealOrPrice = offer.type === 'deal' || offer.type === 'price'
  const isExplicitFree = Boolean(activeGame?.isFree || activeGame?.isAlwaysFree)
  const isFree =
    offer.type === 'free_now' ||
    offer.type === 'always_free' ||
    (!isDealOrPrice && !isComingSoon && isExplicitFree)
  const releaseInfo =
    activeGame.releaseLabel ||
    (activeGame.startDate
      ? `Free starting ${new Date(activeGame.startDate).toLocaleDateString('en-IN', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })}`
      : null) ||
    (activeGame.released ? `Releases ${activeGame.released}` : 'Release date TBA')

  const effectiveCtaUrl =
    offer.ctaUrl ||
    (isFree || isComingSoon ? activeGame?.url || activeGame?.stores?.[0]?.url || null : null)
  const ctaLabel =
    offer.type === 'free_now'
      ? 'Claim now'
      : isFree
        ? offer.ctaText || 'Claim free'
        : isComingSoon && !isDealOrPrice && effectiveCtaUrl
          ? activeGame?.stores?.[0]?.name
            ? `View on ${activeGame.stores[0].name}`
            : 'View store page'
          : offer.ctaText || (offer.store ? `Get deal on ${offer.store}` : 'Get deal')

  const timerLabel = isDealOrPrice && offer.expiry
    ? formatDealExpiry(offer.expiry) || 'Ending soon'
    : isFree && offer.endDate
      ? formatTimeLeft(offer.endDate)?.text || 'Ending soon'
      : null

  return (
    <div
      className={`gdm-backdrop ${closing ? 'is-closing' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
      role="presentation"
    >
      <div
        ref={dialogRef}
        className={`gdm-dialog ${closing ? 'is-closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-detail-title"
        onKeyDown={handleKeyDown}
      >
        {/* LEFT COLUMN */}
        <div className="gdm-left">
          <div className="gdm-art">
            <SafeImage
              steamAppID={activeGame.steamAppId}
              src={rawgImage(activeGame.background_image || activeGame.image, 640)}
              alt={title}
              className="gdm-art__img"
              fallbackText={title.slice(0, 1)}
            />
            <div className="gdm-art__fade" aria-hidden="true" />

            <div className="gdm-art__actions">
              <button
                type="button"
                className={`gdm-ib ${actions.wishlisted ? 'is-on' : ''} ${actions.owned ? 'is-owned' : ''}`}
                onClick={(e) => {
                  e.stopPropagation()
                  if (!actions.owned) actions.onToggleWishlist()
                }}
                disabled={actions.owned}
                aria-pressed={actions.wishlisted}
                aria-disabled={actions.owned}
                aria-label={
                  actions.owned
                    ? `${title} is in your library`
                    : actions.wishlisted
                      ? `Remove ${title} from wishlist`
                      : `Add ${title} to wishlist`
                }
                title={
                  actions.owned
                    ? 'In Library (Owned)'
                    : actions.wishlisted
                      ? 'Saved to Wishlist'
                      : 'Add to Wishlist'
                }
              >
                <HeartIcon size={20} active={actions.wishlisted} />
              </button>
              <button
                ref={closeBtnRef}
                type="button"
                className="gdm-ib"
                onClick={requestClose}
                aria-label="Close"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="gdm-art__overlay">
              <div className="gdm-tags">
                <span className="gdm-tg gdm-tg--pc">
                  {offer.type === 'console' ? 'CONSOLE' : 'PC'}
                </span>
                {primaryGenre && <span className="gdm-tg gdm-tg--genre">{primaryGenre}</span>}
                {isDealOrPrice && offer.discount > 0 && (
                  <span className="gdm-tg gdm-tg--sale">ON SALE</span>
                )}
                {isFree && <span className="gdm-tg gdm-tg--free">FREE</span>}
                {isComingSoon && !isDealOrPrice && !isFree && (
                  <span className="gdm-tg gdm-tg--pc">
                    {activeGame.isUpcomingGiveaway ? 'COMING FREE' : 'COMING SOON'}
                  </span>
                )}
              </div>
              <h1 id="game-detail-title" className="gdm-title">
                {title}
              </h1>
            </div>
          </div>

          <div className="gdm-left__body">
            {(rating || hasPlatforms || storePrices.length > 0 || releaseYear) && (
              <div className="gdm-meta">
                {rating && (
                  <span className="gdm-meta__rating" title={`Rating: ${rating}/5`}>
                    <StarIcon size={16} color="#FFC53D" fill="#FFC53D" aria-hidden="true" />
                    <span>{rating}</span>
                  </span>
                )}
                {rating && (hasPlatforms || releaseYear || storePrices.length > 0) && (
                  <span aria-hidden="true">·</span>
                )}
                {hasPlatforms && (
                  <span className="gdm-meta__platforms" aria-label="Platforms">
                    <PlatformIcons platforms={activeGame.platforms} size={16} />
                  </span>
                )}
                {!hasPlatforms && releaseYear && <span>{releaseYear}</span>}
                {storePrices.length > 0 && (
                  <>
                    {(hasPlatforms || releaseYear) && <span aria-hidden="true">·</span>}
                    <span>
                      {storePrices.length} {storePrices.length === 1 ? 'store' : 'stores'}
                    </span>
                  </>
                )}
              </div>
            )}

            {/* Best Price Box */}
            <div className={`gdm-price-box ${(isDealOrPrice || isFree) ? 'is-active' : ''}`}>
              {livePriceLoading ? (
                <div aria-busy="true" aria-label="Loading price">
                  <SkeletonBlock width="140px" height="14px" radius="6px" />
                  <SkeletonBlock
                    width="190px"
                    height="36px"
                    radius="10px"
                    style={{ marginTop: 8 }}
                  />
                </div>
              ) : offer.type === 'console' ? (
                <p className="gdm-notice">
                  <InfoIcon size={16} />
                  <span>{offer.message}</span>
                </p>
              ) : offer.type === 'error' ? (
                <div>
                  <p className="gdm-notice gdm-notice--error">
                    <AlertTriangleIcon size={16} />
                    <span>{offer.message}</span>
                  </p>
                  <button
                    type="button"
                    className="gdm-retry-btn"
                    onClick={() => setRetryCount((c) => c + 1)}
                  >
                    Retry
                  </button>
                </div>
              ) : isDealOrPrice ? (
                <>
                  <div className="gdm-price-box__top">
                    <span className="gdm-price-box__store">
                      <span className="gdm-price-box__dot" aria-hidden="true" />
                      BEST PRICE{offer.store ? ` · ${offer.store}` : ''}
                    </span>
                    {timerLabel && (
                      <span className="gdm-price-box__timer">
                        <span className="gdm-pulse-dot" aria-hidden="true" />
                        <span>{timerLabel}</span>
                      </span>
                    )}
                  </div>
                  <div className="gdm-price-box__values">
                    <span className="gdm-price-now">{offer.formattedPrice}</span>
                    {offer.formattedRegular && offer.discount > 0 && (
                      <span className="gdm-price-was">{offer.formattedRegular}</span>
                    )}
                    {offer.discount > 0 && (
                      <span className="gdm-dc gdm-dc--lg">-{offer.discount}%</span>
                    )}
                  </div>
                </>
              ) : isFree ? (
                <>
                  <div className="gdm-price-box__top">
                    <span className="gdm-price-box__store">
                      <span className="gdm-price-box__dot" aria-hidden="true" />
                      FREE{offer.store ? ` · ${offer.store}` : ''}
                    </span>
                    {timerLabel && (
                      <span className="gdm-price-box__timer">
                        <span className="gdm-pulse-dot" aria-hidden="true" />
                        <span>{timerLabel}</span>
                      </span>
                    )}
                  </div>
                  <div className="gdm-price-box__values">
                    <span className="gdm-price-now gdm-price-now--free">Free</span>
                    {offer.formattedRegular && (
                      <span className="gdm-price-was">{offer.formattedRegular}</span>
                    )}
                  </div>
                </>
              ) : (
                <div>
                  <p className="gdm-notice">
                    <InfoIcon size={16} />
                    <span>{isComingSoon ? releaseInfo : 'No active deals right now'}</span>
                  </p>
                  {!isComingSoon && offer.formattedHistoryLow && (
                    <p className="gdm-history-low-note">
                      Lowest price ever: <strong>{offer.formattedHistoryLow}</strong>
                    </p>
                  )}
                </div>
              )}
            </div>

            {effectiveCtaUrl ? (
              <a
                href={effectiveCtaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="gdm-cta"
              >
                {ctaLabel} <ExternalLinkIcon size={18} aria-hidden="true" />
              </a>
            ) : (
              <span className="gdm-cta gdm-cta--disabled" aria-disabled="true">
                {isComingSoon ? 'Not released yet' : 'No active deal link'}
              </span>
            )}

            <button
              type="button"
              className={`gdm-owned-btn ${actions.owned ? 'is-on' : ''}`}
              onClick={actions.onToggleOwned}
              aria-pressed={actions.owned}
            >
              <CheckIcon size={16} strokeWidth={2.6} color="#2DD4BF" aria-hidden="true" />
              <span>{actions.owned ? 'Owned' : 'I own this'}</span>
            </button>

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
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="gdm-right">
          <div className="gdm-right__head">
            <div className="gdm-right__head-copy">
              <div className="gdm-right__title-row">
                <h2>
                  {storePrices.length > 1
                    ? `Compare ${storePrices.length} stores`
                    : storePrices.length === 1
                      ? 'Available on 1 store'
                      : 'Store comparison'}
                </h2>
                {onSaleStoreCount > 0 && (
                  <span className="gdm-sale-count-pill">
                    {onSaleStoreCount} ON SALE
                  </span>
                )}
              </div>
              <p className="gdm-right__sub">
                Official digital stores &amp; authorized PC key retailers · Prices in INR
              </p>
            </div>
            {storePrices.length > 0 && (
              <CustomSelect
                options={STORE_SORT_OPTIONS}
                value={storeSort}
                ariaLabel="Sort stores"
                className="gdm-sort-select"
                onChange={setStoreSort}
              />
            )}
          </div>

          <div className="gdm-right__content">
            {livePriceLoading && storePrices.length === 0 ? (
              <div className="gdm-store-rows" aria-busy="true" aria-label="Loading store prices">
                {Array.from({ length: 5 }, (_, idx) => (
                  <SkeletonBlock key={`store-skel-${idx}`} height="56px" radius="14px" />
                ))}
              </div>
            ) : storePrices.length > 0 ? (
              <>
                <div className="gdm-store-rows" role="list">
                  {visibleStores.map((s) => {
                    const pct = Math.max(
                      18,
                      Math.min(100, Math.round((Number(s.price || 0) / maxStorePrice) * 100))
                    )
                    const monogram = getStoreMonogram(s.store)
                    return (
                      <a
                        key={`${s.storeId || s.store}`}
                        href={s.url || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        role="listitem"
                        className={`gdm-row ${s.isBest ? 'is-best' : ''}`}
                        onClick={(e) => {
                          if (!s.url) e.preventDefault()
                        }}
                      >
                        <div className="gdm-row__bar" style={{ width: `${pct}%` }} aria-hidden="true" />
                        <span className="gdm-row__left">
                          <span className={`gdm-row__monogram ${s.isBest ? 'is-best' : ''}`} aria-hidden="true">
                            {monogram}
                          </span>
                          <span className="gdm-row__identity">
                            <span className="gdm-row__name">
                              {s.store}
                              {s.isBest && <span className="gdm-best-tg">BEST PRICE</span>}
                            </span>
                            <span className="gdm-row__drm">
                              {s.drm || (s.isOfficial ? 'Official Store' : 'PC Digital Key')}
                            </span>
                          </span>
                        </span>
                        <span className="gdm-row__pr">
                          {!s.isApproximate && s.cut > 0 && (
                            <span className={`gdm-dc ${s.isBest ? '' : 'gdm-dc--alt'}`}>-{s.cut}%</span>
                          )}
                          <span className="gdm-row__now">{s.formattedPrice}</span>
                          {!s.isApproximate && s.formattedRegular && (
                            <span className="gdm-row__was">{s.formattedRegular}</span>
                          )}
                          <span className="gdm-row__ext-box" aria-hidden="true">
                            <ExternalLinkIcon size={14} />
                          </span>
                        </span>
                      </a>
                    )
                  })}
                </div>

                {hiddenStoresCount > 0 && (
                  <button
                    type="button"
                    className={`gdm-more-btn ${showAllStores ? 'is-open' : ''}`}
                    onClick={() => setShowAllStores((prev) => !prev)}
                  >
                    <span>
                      {showAllStores
                        ? 'Show fewer stores'
                        : `Show ${hiddenStoresCount} more ${hiddenStoresCount === 1 ? 'store' : 'stores'}`}
                    </span>
                    <span className="gdm-more-btn__chev" aria-hidden="true">⌄</span>
                  </button>
                )}

                {hasApproximateStore && (
                  <p className="gdm-approx-note">{APPROXIMATE_PRICE_NOTE}</p>
                )}
              </>
            ) : (
              <div className="gdm-empty-stores">
                {offer.type === 'console'
                  ? 'Live PC store comparison is unavailable for console-only titles.'
                  : 'No live PC store listings available for this title right now.'}
              </div>
            )}

            {!editionsLoading && otherEditions.length > 0 && (
              <div className="gdm-editions-section">
                <div className="gdm-editions-head">
                  <div className="gdm-section-label">OTHER EDITIONS &amp; BUNDLES</div>
                  <span className="gdm-editions-count">
                    {otherEditions.length} related {otherEditions.length === 1 ? 'edition' : 'editions'}
                  </span>
                </div>
                <div className="gdm-editions">
                  {otherEditions.map((ed) => {
                    const isBundle = ed.editionTone === 'bundle'
                    return (
                      <button
                        key={ed.itadId}
                        type="button"
                        className={`gdm-ed ${isBundle ? 'gdm-ed--bundle' : ''}`}
                        onClick={() => {
                          setActiveGame(ed)
                          setLivePrice(null)
                          setLivePriceError(null)
                          setShowAllStores(false)
                        }}
                      >
                        <div className="gdm-ed__top">
                          {ed.editionLabel && ed.editionLabel !== 'Base Game' ? (
                            <span
                              className={`gdm-tg ${isBundle ? 'gdm-tg--bundle' : 'gdm-tg--definitive'}`}
                            >
                              {ed.editionLabel}
                            </span>
                          ) : (
                            <span className="gdm-tg gdm-tg--standard">Standard</span>
                          )}
                          {ed.bestPrice?.cut > 0 && (
                            <span className="gdm-dc">-{ed.bestPrice.cut}%</span>
                          )}
                        </div>
                        <div className="gdm-ed__body">
                          <span className="gdm-ed__title">{ed.title}</span>
                          <span className="gdm-ed__price">
                            {ed.bestPrice ? (
                              <>
                                <span className="gdm-ed__now">
                                  {formatIndiaStorePrice(
                                    formatDealPrice(ed.bestPrice.price),
                                    Boolean(
                                      ed.bestPrice.isApproximate ??
                                        getIndiaStoreMeta(ed.bestPrice.storeId, ed.bestPrice.store).isApproximate
                                    )
                                  )}
                                </span>
                                <span className="gdm-ed__store">
                                  {ed.bestPrice.cut > 0
                                    ? `Best on ${ed.bestPrice.store || 'Store'}`
                                    : ed.bestPrice.store || 'Store'}
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="gdm-ed__none">No deal</span>
                                <span className="gdm-ed__inspect">Inspect →</span>
                              </>
                            )}
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <footer className="gdm-footer">
              <a
                href={rawgUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="gdm-rawg-link"
              >
                Data from RAWG <ExternalLinkIcon size={13} aria-hidden="true" />
              </a>
            </footer>
          </div>
        </div>
      </div>
    </div>
  )
}
