import { memo, useEffect, useMemo, useState, useRef, useCallback } from 'react'
import '../styles/dealsPage.css'
import DealCard from '../components/DealCard'
import CustomSelect from '../components/CustomSelect'
import CarouselDots from '../components/CarouselDots'
import MobileFilterSheet, { MobileFilterBar } from '../components/MobileFilterSheet'
import Pagination from '../components/Pagination'
import {
  buildCardImageCandidates,
  getTitleFallbackStyle,
  useCardImage,
} from '../lib/cardImages'
import { mapDealToModalInput } from '../lib/modalInputs'
import {
  SearchIcon,
  RotateCcwIcon,
  CloseIcon,
  StarIcon,
  HeartIcon,
  CheckIcon,
} from '../components/icons'
import {
  AUTOPLAY_INTERVAL_MS,
  DRAG_CLICK_THRESHOLD_PX,
  isDragGesture,
  resolveSwipeDelta,
  shouldAutoAdvance,
  wrapSlideIndex,
} from '../lib/dealsCarousel'
import { SlidersHorizontal } from 'lucide-react'
import {
  MAX_PRICE_CAP,
  formatDealPrice,
  formatStoreName,
  formatShortStoreName,
  formatShortDealTime,
  formatDealTitle,
  parseDealsParams,
  serializeDealsParams,
  filterAndSortDeals,
  useDeals,
} from '../lib/dealsData'

const PAGE_SIZE = 10

const PRICE_CAP_OPTIONS = [
  { label: 'Any', value: MAX_PRICE_CAP },
  { label: 'Under ₹500', value: 500 },
  { label: 'Under ₹1,000', value: 1000 },
  { label: 'Under ₹2,000', value: 2000 },
]

const DEALS_SORT_OPTIONS = [
  { value: 'deals', label: 'Best deals' },
  { value: 'savings', label: 'Biggest discount' },
  { value: 'price', label: 'Lowest price' },
  { value: 'newest', label: 'Newest release' },
  { value: 'expiry', label: 'Ending soon' },
]

function DealArtwork({ title, candidates, resetKey, className = 'dl-card__img', priority = false }) {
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

function resolveDealActions(deal, resolvedStore, finalDealUrl, getGameActions) {
  if (typeof getGameActions !== 'function') {
    return { owned: false, wishlisted: false, onToggleOwned: () => {}, onToggleWishlist: () => {} }
  }
  return getGameActions({
    title: deal.title || 'Game',
    platform: resolvedStore,
    image: deal.image,
    source: 'deal',
    sourceId: deal.itadId,
    url: finalDealUrl,
  })
}

function buildHeroCandidates(deal) {
  if (!deal) return []
  const list = []
  const seen = new Set()
  const push = (src, source) => {
    if (!src || typeof src !== 'string') return
    const t = src.trim()
    if (!t || seen.has(t)) return
    seen.add(t)
    list.push({ src: t, source })
  }
  const appId = deal.steamAppId != null ? String(deal.steamAppId).trim() : ''
  if (appId && appId !== '0' && appId !== 'null' && appId !== 'undefined') {
    push(`https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`, 'steam-header')
    push(`https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_hero.jpg`, 'steam-hero')
  }
  if (deal.image) push(deal.image, 'metadata-image')
  for (const c of buildCardImageCandidates({ steamAppId: deal.steamAppId, image: deal.image })) {
    push(c.src, c.source)
  }
  return list
}

const DealsHeroCard = memo(function DealsHeroCard({ deals = [], getGameActions, onOpenGameDetail }) {
  const [heroIndex, setHeroIndex] = useState(0)
  const [dragOffset, setDragOffset] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [isTouching, setIsTouching] = useState(false)
  const [isTabHidden, setIsTabHidden] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [timerResetKey, setTimerResetKey] = useState(0)

  const suppressClickRef = useRef(false)
  const dragStateRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    lockedAxis: null,
    dx: 0,
  })

  const safeDeals = useMemo(
    () => (Array.isArray(deals) ? deals.filter((d) => d && d.itadId) : []),
    [deals]
  )
  const count = safeDeals.length
  const activeIdx = wrapSlideIndex(heroIndex, count)
  const nextIdx = wrapSlideIndex(activeIdx + 1, count)
  const activeDeal = safeDeals[activeIdx] || null

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!mq) return undefined
    const update = () => setReducedMotion(Boolean(mq.matches))
    update()
    mq.addEventListener?.('change', update)
    return () => mq.removeEventListener?.('change', update)
  }, [])

  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const onVis = () => setIsTabHidden(document.visibilityState === 'hidden')
    onVis()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const isPaused = isHovered || isFocused || isTouching || isDragging

  useEffect(() => {
    if (!shouldAutoAdvance({ count, isPaused, isTabHidden, reducedMotion })) {
      return undefined
    }
    const id = window.setInterval(() => {
      setHeroIndex((prev) => wrapSlideIndex(prev + 1, count))
    }, AUTOPLAY_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [count, isPaused, isTabHidden, reducedMotion, timerResetKey])

  const goToSlide = useCallback(
    (nextIndex) => {
      if (count <= 0) return
      setHeroIndex(wrapSlideIndex(nextIndex, count))
      setTimerResetKey((k) => k + 1)
    },
    [count]
  )

  const handleKeyDown = useCallback(
    (e) => {
      if (count < 2) return
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        goToSlide(activeIdx - 1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        goToSlide(activeIdx + 1)
      }
    },
    [count, activeIdx, goToSlide]
  )

  const handlePointerDown = useCallback((e) => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      setIsTouching(true)
    }
    if (count < 2) return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    if (e.target.closest('button:not(.wr-card-open-btn), a')) return

    suppressClickRef.current = false
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: Date.now(),
      lockedAxis: null,
      dx: 0,
    }
  }, [count])

  const handlePointerMove = useCallback((e) => {
    const st = dragStateRef.current
    if (!st.active || st.pointerId !== e.pointerId) return
    const dx = e.clientX - st.startX
    const dy = e.clientY - st.startY

    if (!st.lockedAxis) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) >= DRAG_CLICK_THRESHOLD_PX) {
        st.active = false
        setIsDragging(false)
        setDragOffset(0)
        return
      }
      if (isDragGesture(dx)) {
        st.lockedAxis = 'x'
        suppressClickRef.current = true
        setIsDragging(true)
      } else {
        return
      }
    }

    st.dx = dx
    setDragOffset(dx)
  }, [])

  const finishDrag = useCallback(
    (e) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        setIsTouching(false)
        setTimerResetKey((k) => k + 1)
      }
      const st = dragStateRef.current
      if (!st.active || (e.pointerId != null && st.pointerId !== e.pointerId)) return
      const wasHorizontal = st.lockedAxis === 'x'
      const dx = st.dx
      const elapsed = Math.max(1, Date.now() - st.startTime)
      st.active = false
      st.lockedAxis = null
      st.dx = 0
      setIsDragging(false)
      setDragOffset(0)

      if (wasHorizontal) {
        const delta = resolveSwipeDelta({
          deltaX: dx,
          velocityX: dx / elapsed,
        })
        if (delta !== 0) {
          goToSlide(activeIdx + delta)
        }
        window.setTimeout(() => {
          suppressClickRef.current = false
        }, 0)
      }
    },
    [activeIdx, goToSlide]
  )

  const handleClickCapture = useCallback((e) => {
    if (suppressClickRef.current) {
      e.preventDefault()
      e.stopPropagation()
      suppressClickRef.current = false
    }
  }, [])

  if (!activeDeal) return null

  const activeTitle = formatDealTitle(activeDeal.title) || activeDeal.title || 'Game'
  const isUserInteracting = isHovered || isFocused || isTouching || isDragging

  return (
    <section
      className="dl-hero"
      role="region"
      aria-roledescription="carousel"
      aria-label="Top pick deals"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setIsHovered(true)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setIsHovered(false)
      }}
      onFocusCapture={(e) => {
        const isKb = typeof e.target?.matches === 'function' && e.target.matches(':focus-visible')
        if (isKb) setIsFocused(true)
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setIsFocused(false)
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClickCapture={handleClickCapture}
    >
      <div
        className={`dl-hero__track ${isDragging ? 'is-dragging' : ''}`}
        style={{
          transform: `translate3d(calc(-${activeIdx * 100}% + ${dragOffset}px), 0, 0)`,
        }}
      >
        {safeDeals.map((deal, idx) => {
          const isSlideActive = idx === activeIdx
          const shouldLoadImage = idx === activeIdx || idx === nextIdx
          const resolvedStore = formatStoreName(deal.shop?.name || 'PC Store')
          const shortStore = formatShortStoreName(deal.shop?.name || 'PC Store')
          const salePrice = Number(deal.price || 0)
          const regularPrice = Number(deal.regular || 0)
          const cut = Math.round(Number(deal.cut || 0))
          const expiryLabel = formatShortDealTime(deal.expiry)
          const displayTitle = formatDealTitle(deal.title) || deal.title || 'Game'
          const finalDealUrl = deal.directUrl || deal.url || '#'
          const actions = resolveDealActions(deal, resolvedStore, finalDealUrl, getGameActions)
          const candidates = shouldLoadImage ? buildHeroCandidates(deal) : []

          return (
            <article
              key={deal.itadId}
              className="dl-hero__slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`${idx + 1} of ${count}`}
              aria-hidden={!isSlideActive}
            >
              <div className="dl-hero__art">
                {shouldLoadImage && (
                  <DealArtwork
                    title={displayTitle}
                    candidates={candidates}
                    resetKey={`hero-${deal.itadId}|${deal.steamAppId || ''}`}
                    className="dl-hero__img"
                    priority={idx === 0}
                  />
                )}
                <div className="dl-hero__fade" aria-hidden="true" />
                {cut > 0 && <span className="dl-hero__off">-{cut}%</span>}
              </div>

              <div className="dl-hero__body">
                <div className="dl-hero__kicker">
                  <StarIcon size={13} color="#FFC53D" fill="#FFC53D" aria-hidden="true" />
                  <span>TOP PICK · EDITORS’ CHOICE</span>
                </div>

                <h2 className="dl-hero__title" title={displayTitle}>
                  <button
                    type="button"
                    tabIndex={isSlideActive ? 0 : -1}
                    className="wr-card-open-btn dl-hero__title-btn"
                    onClick={(e) => onOpenGameDetail?.(mapDealToModalInput(deal), e.currentTarget)}
                    aria-label={`View details for ${displayTitle}`}
                  >
                    {displayTitle}
                  </button>
                </h2>

                <div className="dl-mt" style={{ fontSize: 13 }}>
                  <span className="dl-st">{shortStore}</span>
                  {deal.reviewPercent != null && (
                    <span className="dl-rt">★ {deal.reviewPercent}%</span>
                  )}
                  {expiryLabel && (
                    <span className="dl-tm" style={{ marginLeft: 0 }}>
                      {expiryLabel}
                    </span>
                  )}
                </div>

                <div className="dl-hero__price">
                  <b>{formatDealPrice(salePrice)}</b>
                  {regularPrice > salePrice && <s>{formatDealPrice(regularPrice)}</s>}
                </div>

                <div className="dl-ac">
                  <a
                    href={finalDealUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={isSlideActive ? 0 : -1}
                    className="dl-gd dl-hero__cta"
                    onClick={(e) => {
                      if (!finalDealUrl || finalDealUrl === '#') e.preventDefault()
                    }}
                  >
                    Get deal on {shortStore}
                  </a>
                  <button
                    type="button"
                    tabIndex={isSlideActive ? 0 : -1}
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      if (!actions.owned) actions.onToggleWishlist()
                    }}
                    disabled={actions.owned}
                    className={`dl-ib dl-hero__ib ${actions.wishlisted ? 'is-on' : ''} ${actions.owned ? 'is-disabled' : ''}`}
                    aria-pressed={Boolean(actions.wishlisted)}
                    aria-label={
                      actions.owned
                        ? `${deal.title} is in your library`
                        : actions.wishlisted
                          ? `Remove ${deal.title} from wishlist`
                          : `Add ${deal.title} to wishlist`
                    }
                  >
                    <HeartIcon size={20} active={actions.wishlisted} />
                  </button>
                  <button
                    type="button"
                    tabIndex={isSlideActive ? 0 : -1}
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      actions.onToggleOwned()
                    }}
                    className={`dl-ib dl-hero__ib dl-ib--owned ${actions.owned ? 'is-on' : ''}`}
                    aria-pressed={Boolean(actions.owned)}
                    aria-label={actions.owned ? `Remove ${deal.title} from owned` : `Mark ${deal.title} as owned`}
                  >
                    <CheckIcon size={20} strokeWidth={2.4} />
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      <CarouselDots
        slides={safeDeals}
        activeIndex={activeIdx}
        onSelect={goToSlide}
        centered
        ariaLabel="Top pick slides"
      />

      <div className="sr-only" aria-live={isUserInteracting ? 'polite' : 'off'}>
        Slide {activeIdx + 1} of {count}: {activeTitle}
      </div>
    </section>
  )
})

export default function Deals({ getGameActions, onAvailabilityChange, onNavigate, onOpenGameDetail }) {
  const initialParams = useMemo(() => {
    if (typeof window === 'undefined') return parseDealsParams('')
    return parseDealsParams(window.location.search)
  }, [])

  const [store, setStore] = useState(initialParams.store)
  const [tier, setTier] = useState(initialParams.tier)
  const [minDiscount, setMinDiscount] = useState(initialParams.minDiscount)
  const [sort, setSort] = useState(initialParams.sort)
  const [searchQuery, setSearchQuery] = useState(initialParams.q)
  const [debouncedQuery, setDebouncedQuery] = useState(initialParams.q)
  const [lowestOnly, setLowestOnly] = useState(initialParams.lowestOnly)
  const [wellReviewed, setWellReviewed] = useState(initialParams.wellReviewed)
  const [maxPrice, setMaxPrice] = useState(initialParams.maxPrice)
  const [page, setPage] = useState(initialParams.page)
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const mobileFilterBtnRef = useRef(null)

  const {
    deals: allDeals,
    stores,
    updatedLabel,
    isStale,
    loading,
    error,
    errorMessage,
    reload,
  } = useDeals({ subscribeToTime: true })

  const searchTimerRef = useRef(null)
  useEffect(() => () => clearTimeout(searchTimerRef.current), [])

  function handleSearchChange(e) {
    const val = e.target.value
    setSearchQuery(val)
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
    searchTimerRef.current = setTimeout(() => {
      setDebouncedQuery(val)
      setPage(1)
    }, 200)
  }

  // URL Sync
  useEffect(() => {
    if (typeof window === 'undefined') return
    const currentParams = parseDealsParams(window.location.search)
    const nextState = {
      store,
      tier,
      minDiscount,
      sort,
      q: debouncedQuery,
      lowestOnly,
      wellReviewed,
      maxPrice,
      page,
    }
    const nextQuery = serializeDealsParams(nextState)
    const currentQuery = serializeDealsParams(currentParams)

    if (nextQuery !== currentQuery) {
      window.history.replaceState({}, '', `/deals${nextQuery}`)
    }
  }, [store, tier, minDiscount, sort, debouncedQuery, lowestOnly, wellReviewed, maxPrice, page])

  useEffect(() => {
    function onPopState() {
      const p = parseDealsParams(window.location.search)
      setStore(p.store)
      setTier(p.tier)
      setMinDiscount(p.minDiscount)
      setSort(p.sort)
      setSearchQuery(p.q)
      setDebouncedQuery(p.q)
      setLowestOnly(p.lowestOnly)
      setWellReviewed(p.wellReviewed)
      setMaxPrice(p.maxPrice)
      setPage(p.page)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const storeChips = useMemo(() => {
    const formatChipLabel = (name) => {
      const s = formatShortStoreName(name) || formatStoreName(name)
      return s === 'Microsoft' || s === 'Microsoft Store' ? 'MS Store' : s
    }
    if (Array.isArray(stores) && stores.length > 0) {
      return stores.map((s) => ({
        id: String(s.id),
        label: formatChipLabel(s.name),
      }))
    }
    return [
      { id: '61', label: 'Steam' },
      { id: '16', label: 'Epic' },
      { id: '52', label: 'EA' },
      { id: '48', label: 'MS Store' },
    ]
  }, [stores])

  const filteredDeals = useMemo(() => {
    return filterAndSortDeals(allDeals, {
      q: debouncedQuery,
      store,
      tier,
      minDiscount,
      maxPrice,
      lowestOnly,
      wellReviewed,
      sort,
    })
  }, [allDeals, debouncedQuery, store, tier, minDiscount, maxPrice, lowestOnly, wellReviewed, sort])

  const topPickDeals = useMemo(() => {
    if (!Array.isArray(allDeals)) return []
    return allDeals.filter((d) => d && d.topPick).slice(0, 4)
  }, [allDeals])

  const moreFilterCount =
    (tier !== 'all' ? 1 : 0) +
    (minDiscount !== '0' ? 1 : 0) +
    (maxPrice < MAX_PRICE_CAP ? 1 : 0) +
    (lowestOnly ? 1 : 0) +
    (wellReviewed ? 1 : 0)

  const totalPages = Math.max(1, Math.ceil(filteredDeals.length / PAGE_SIZE))
  const safePage = Math.min(Math.max(1, page), totalPages)

  const pagedDeals = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredDeals.slice(start, start + PAGE_SIZE)
  }, [filteredDeals, safePage])

  const handlePageChange = useCallback((newPage) => {
    setPage(newPage)
    const catalogEl = document.getElementById('deals-catalog')
    if (catalogEl) {
      catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [])

  useEffect(() => {
    if (typeof onAvailabilityChange === 'function') {
      onAvailabilityChange(filteredDeals)
    }
  }, [onAvailabilityChange, filteredDeals])

  const isFiltered = Boolean(
    store !== '' ||
      tier !== 'all' ||
      minDiscount !== '0' ||
      sort !== 'deals' ||
      debouncedQuery !== '' ||
      lowestOnly ||
      wellReviewed ||
      maxPrice < MAX_PRICE_CAP
  )

  function handleResetFilters() {
    setStore('')
    setTier('all')
    setMinDiscount('0')
    setSort('deals')
    setSearchQuery('')
    setDebouncedQuery('')
    setLowestOnly(false)
    setWellReviewed(false)
    setMaxPrice(MAX_PRICE_CAP)
    setPage(1)
  }

  const headerSubtitle = [updatedLabel, isStale ? 'Prices may be out of date.' : '']
    .filter(Boolean)
    .join(' · ')

  return (
    <section className="dl-page" aria-label="India PC Game Deals">
      <div className="dl-inner">
        {/* Header */}
        <header id="deals-catalog" className="dl-header">
          <div>
            <p className="dl-eyebrow">INDIA PC STORE DEALS</p>
            <div className="dl-title-row">
              <h1 className="dl-heading">
                Game <em>Deals</em>
              </h1>
              <span className="dl-count-pill">
                {loading ? 'Loading...' : `${filteredDeals.length} deals`}
              </span>
            </div>
            <p className="dl-updated" role={isStale ? 'status' : undefined}>
              {headerSubtitle || '\u00A0'}
            </p>
          </div>

          <label className="dl-search">
            <SearchIcon size={18} strokeWidth={2} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder="Search deals by title…"
              aria-label="Filter deals by title"
            />
            {searchQuery && (
              <button
                type="button"
                className="dl-search__clear"
                onClick={() => {
                  setSearchQuery('')
                  setDebouncedQuery('')
                  setPage(1)
                }}
                aria-label="Clear search"
              >
                <CloseIcon size={14} />
              </button>
            )}
          </label>
        </header>

        {/* Top Pick Hero */}
        {loading && !searchQuery && safePage === 1 && (
          <div className="dl-hero dl-hero--skeleton" aria-hidden="true">
            <div className="dl-hero__art lr-skeleton" />
            <div className="dl-hero__body" />
          </div>
        )}
        {!loading && !searchQuery && topPickDeals.length > 0 && safePage === 1 && (
          <DealsHeroCard
            deals={topPickDeals}
            getGameActions={getGameActions}
            onOpenGameDetail={onOpenGameDetail}
          />
        )}

        {/* Mobile Filter Strip + Bottom Sheet (<= 640px) */}
        <MobileFilterBar
          activeKey={store || 'all'}
          filterCount={moreFilterCount + (sort !== 'deals' ? 1 : 0)}
          onOpenFilters={() => setMobileFiltersOpen(true)}
          triggerRef={mobileFilterBtnRef}
          ariaLabel="Deal store filters"
          chips={
            <>
              <button
                type="button"
                className={`dl-ch ${!store ? 'is-active' : ''}`}
                onClick={() => {
                  setStore('')
                  setPage(1)
                }}
                aria-pressed={!store}
              >
                All stores
              </button>
              {storeChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className={`dl-ch ${store === chip.id ? 'is-active' : ''}`}
                  onClick={() => {
                    setStore(store === chip.id ? '' : chip.id)
                    setPage(1)
                  }}
                  aria-pressed={store === chip.id}
                >
                  {chip.label}
                </button>
              ))}
            </>
          }
        />

        <MobileFilterSheet
          open={mobileFiltersOpen}
          onClose={() => setMobileFiltersOpen(false)}
          onReset={handleResetFilters}
          resultCountLabel={`Show ${filteredDeals.length} ${filteredDeals.length === 1 ? 'deal' : 'deals'}`}
          title="Filter & Sort Deals"
          triggerRef={mobileFilterBtnRef}
        >
          <div className="mfs-group">
            <span className="mfs-group__label">Sort by</span>
            <div className="mfs-chips">
              {DEALS_SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`dl-ch ${sort === opt.value ? 'is-active' : ''}`}
                  onClick={() => {
                    setSort(opt.value)
                    setPage(1)
                  }}
                  aria-pressed={sort === opt.value}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mfs-group">
            <span className="mfs-group__label">Tier</span>
            <div className="mfs-chips">
              {[
                { value: 'all', label: 'All' },
                { value: 'aaa', label: 'AAA' },
                { value: 'aa', label: 'AA' },
                { value: 'indie', label: 'Indie' },
              ].map((t) => (
                <button
                  key={t.value}
                  type="button"
                  className={`dl-ch ${tier === t.value ? 'is-active' : ''}`}
                  onClick={() => {
                    setTier(t.value === 'all' ? 'all' : tier === t.value ? 'all' : t.value)
                    setPage(1)
                  }}
                  aria-pressed={tier === t.value}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mfs-group">
            <span className="mfs-group__label">Minimum discount</span>
            <div className="mfs-chips">
              {[
                { value: '0', label: 'Any' },
                { value: '25', label: '25%+' },
                { value: '50', label: '50%+' },
                { value: '75', label: '75%+' },
              ].map((c) => (
                <button
                  key={c.value}
                  type="button"
                  className={`dl-ch ${minDiscount === c.value ? 'is-active' : ''}`}
                  onClick={() => {
                    setMinDiscount(c.value === '0' ? '0' : minDiscount === c.value ? '0' : c.value)
                    setPage(1)
                  }}
                  aria-pressed={minDiscount === c.value}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mfs-group">
            <span className="mfs-group__label">Max price</span>
            <div className="mfs-chips">
              {PRICE_CAP_OPTIONS.map((opt) => {
                const isActive =
                  opt.value >= MAX_PRICE_CAP ? maxPrice >= MAX_PRICE_CAP : maxPrice === opt.value
                return (
                  <button
                    key={opt.label}
                    type="button"
                    className={`dl-ch ${isActive ? 'is-active' : ''}`}
                    onClick={() => {
                      setMaxPrice(opt.value)
                      setPage(1)
                    }}
                    aria-pressed={isActive}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mfs-group">
            <span className="mfs-group__label">Highlights</span>
            <div className="mfs-chips">
              <button
                type="button"
                className={`dl-ch ${lowestOnly ? 'is-active' : ''}`}
                onClick={() => {
                  setLowestOnly(!lowestOnly)
                  setPage(1)
                }}
                aria-pressed={lowestOnly}
              >
                Lowest ever
              </button>
              <button
                type="button"
                className={`dl-ch ${wellReviewed ? 'is-active' : ''}`}
                onClick={() => {
                  setWellReviewed(!wellReviewed)
                  setPage(1)
                }}
                aria-pressed={wellReviewed}
              >
                Well reviewed
              </button>
            </div>
          </div>
        </MobileFilterSheet>

        {/* Filters Panel (Desktop / Tablet) */}
        <div className="dl-filters" role="region" aria-label="Deal filters">
          <div className="dl-filters__row">
            <div className="dl-g">
              <span className="dl-lb">STORE</span>
              <button
                type="button"
                className={`dl-ch ${!store ? 'is-active' : ''}`}
                onClick={() => {
                  setStore('')
                  setPage(1)
                }}
                aria-pressed={!store}
              >
                All stores
              </button>
              {storeChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className={`dl-ch ${store === chip.id ? 'is-active' : ''}`}
                  onClick={() => {
                    setStore(store === chip.id ? '' : chip.id)
                    setPage(1)
                  }}
                  aria-pressed={store === chip.id}
                >
                  {chip.label}
                </button>
              ))}

              <span className="dl-divider" aria-hidden="true" />

              <button
                type="button"
                className={`dl-ch dl-more-toggle ${moreFiltersOpen ? 'is-active' : ''}`}
                onClick={() => setMoreFiltersOpen((prev) => !prev)}
                aria-expanded={moreFiltersOpen}
                aria-controls="deals-more-filters-panel"
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>More filters</span>
                {moreFilterCount > 0 && (
                  <span className="dl-more-badge">{moreFilterCount}</span>
                )}
              </button>
            </div>

            <div className="dl-sort">
              <CustomSelect
                options={DEALS_SORT_OPTIONS}
                value={sort}
                ariaLabel="Sort deals"
                prefixLabel="Sort:"
                onChange={(nextSort) => {
                  setSort(nextSort)
                  setPage(1)
                }}
              />
            </div>
          </div>

          {moreFiltersOpen && (
            <div id="deals-more-filters-panel" className="dl-more-panel">
              <div className="dl-g">
                <span className="dl-lb">TIER</span>
                {[
                  { value: 'all', label: 'All' },
                  { value: 'aaa', label: 'AAA' },
                  { value: 'aa', label: 'AA' },
                  { value: 'indie', label: 'Indie' },
                ].map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    className={`dl-ch ${tier === t.value ? 'is-active' : ''}`}
                    onClick={() => {
                      setTier(t.value === 'all' ? 'all' : tier === t.value ? 'all' : t.value)
                      setPage(1)
                    }}
                    aria-pressed={tier === t.value}
                  >
                    {t.label}
                  </button>
                ))}

                <span className="dl-divider" aria-hidden="true" />

                <span className="dl-lb">CUT</span>
                {[
                  { value: '0', label: 'Any' },
                  { value: '25', label: '25%+' },
                  { value: '50', label: '50%+' },
                  { value: '75', label: '75%+' },
                ].map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`dl-ch ${minDiscount === c.value ? 'is-active' : ''}`}
                    onClick={() => {
                      setMinDiscount(c.value === '0' ? '0' : minDiscount === c.value ? '0' : c.value)
                      setPage(1)
                    }}
                    aria-pressed={minDiscount === c.value}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="dl-g">
                <span className="dl-lb">PRICE</span>
                {PRICE_CAP_OPTIONS.map((opt) => {
                  const isActive =
                    opt.value >= MAX_PRICE_CAP ? maxPrice >= MAX_PRICE_CAP : maxPrice === opt.value
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      className={`dl-ch ${isActive ? 'is-active' : ''}`}
                      onClick={() => {
                        setMaxPrice(opt.value)
                        setPage(1)
                      }}
                      aria-pressed={isActive}
                    >
                      {opt.label}
                    </button>
                  )
                })}

                <span className="dl-divider" aria-hidden="true" />

                <button
                  type="button"
                  className={`dl-ch ${lowestOnly ? 'is-active' : ''}`}
                  onClick={() => {
                    setLowestOnly(!lowestOnly)
                    setPage(1)
                  }}
                  aria-pressed={lowestOnly}
                  title="Filter by games at their lowest recorded price"
                >
                  Lowest ever
                </button>

                <button
                  type="button"
                  className={`dl-ch ${wellReviewed ? 'is-active' : ''}`}
                  onClick={() => {
                    setWellReviewed(!wellReviewed)
                    setPage(1)
                  }}
                  aria-pressed={wellReviewed}
                  title="Show only games with 75%+ positive reviews"
                >
                  Well reviewed
                </button>

                {isFiltered && (
                  <button
                    type="button"
                    className="dl-reset-link"
                    onClick={handleResetFilters}
                    title="Reset all filters to default"
                  >
                    <RotateCcwIcon size={12} strokeWidth={2.5} />
                    Reset filters
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sale Calendar Banner */}
        <div className="dl-sale-banner">
          <span>
            <b>Waiting for a bigger discount?</b> See which sales are live and what’s coming next.
          </span>
          <a
            href="/sales"
            onClick={(e) => {
              e.preventDefault()
              onNavigate?.('sales')
            }}
          >
            Sale calendar →
          </a>
        </div>

        {error && (
          <div className="dl-error" role="alert">
            <p>{errorMessage || 'Could not load deals. Check your connection and try again.'}</p>
            <button
              type="button"
              onClick={reload}
              className="dl-reset-btn"
              aria-label="Retry loading deals"
            >
              Retry
            </button>
          </div>
        )}

        {/* Deals Grid */}
        <div className="dl-grid" role="region" aria-label="Deals list" aria-busy={loading}>
          {loading
            ? Array.from({ length: PAGE_SIZE }).map((_, i) => (
                <DealCard key={`skel-${i}`} loading />
              ))
            : pagedDeals.map((deal) => (
                <DealCard
                  key={deal.itadId}
                  deal={deal}
                  getGameActions={getGameActions}
                  onOpenGameDetail={onOpenGameDetail}
                />
              ))}
        </div>

        {!loading && !error && filteredDeals.length === 0 && (
          <div className="dl-empty">
            <h3>No deals match these filters.</h3>
            <p>
              Try adjusting your search query, increasing the maximum price, or lowering the
              minimum discount.
            </p>
            <button type="button" className="dl-reset-btn" onClick={handleResetFilters}>
              Reset filters
            </button>
          </div>
        )}

        {!loading && !error && filteredDeals.length > PAGE_SIZE && (
          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={handlePageChange}
            ariaLabel="Deals pagination"
          />
        )}
      </div>
    </section>
  )
}
