import { memo, useEffect, useMemo, useState, useRef, useCallback } from 'react'
import '../styles/dealsPage.css'
import CustomSelect from '../components/CustomSelect'
import Pagination from '../components/Pagination'
import { SkeletonBlock } from '../components/Skeleton'
import {
  buildCardImageCandidates,
  getTitleFallbackStyle,
  useCardImage,
} from '../lib/cardImages'
import {
  FlameIcon,
  SearchIcon,
  RotateCcwIcon,
  CloseIcon,
  StarIcon,
  HeartIcon,
  CheckIcon,
} from '../components/icons'
import {
  MAX_PRICE_CAP,
  formatDealPrice,
  formatStoreName,
  formatShortStoreName,
  formatShortDealTime,
  formatDealTitle,
  selectDealBadges,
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

function DealArtwork({ title, candidates, resetKey, className = 'dl-card__img' }) {
  const { currentCandidate, handleImageError } = useCardImage(candidates, resetKey)
  const fallback = getTitleFallbackStyle(title)

  return currentCandidate ? (
    <img
      src={currentCandidate.src}
      alt={title}
      loading="lazy"
      decoding="async"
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

const DealsHeroCard = memo(function DealsHeroCard({ deal, getGameActions }) {
  const candidates = useMemo(
    () => (deal ? buildCardImageCandidates({ steamAppId: deal.steamAppId, image: deal.image }) : []),
    [deal]
  )

  if (!deal || !deal.itadId) return null

  const resolvedStore = formatStoreName(deal.shop?.name || 'PC Store')
  const shortStore = formatShortStoreName(deal.shop?.name || 'PC Store')
  const salePrice = Number(deal.price || 0)
  const regularPrice = Number(deal.regular || 0)
  const cut = Math.round(Number(deal.cut || 0))
  const expiryLabel = formatShortDealTime(deal.expiry)
  const displayTitle = formatDealTitle(deal.title) || deal.title || 'Game'
  const finalDealUrl = deal.directUrl || deal.url || '#'
  const actions = resolveDealActions(deal, resolvedStore, finalDealUrl, getGameActions)

  return (
    <article className="dl-hero" aria-label="Featured Top Pick Deal">
      <div className="dl-hero__art">
        <DealArtwork
          title={displayTitle}
          candidates={candidates}
          resetKey={`hero-${deal.itadId}|${deal.steamAppId || ''}`}
          className="dl-hero__img"
        />
        <div className="dl-hero__fade" aria-hidden="true" />
        {cut > 0 && <span className="dl-hero__off">-{cut}%</span>}
      </div>

      <div className="dl-hero__body">
        <div className="dl-hero__kicker">
          <StarIcon size={13} color="#FFC53D" fill="#FFC53D" aria-hidden="true" />
          <span>TOP PICK · EDITORS’ CHOICE</span>
        </div>

        <h2 className="dl-hero__title">{displayTitle}</h2>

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
            className="dl-gd dl-hero__cta"
            onClick={(e) => {
              if (!finalDealUrl || finalDealUrl === '#') e.preventDefault()
            }}
          >
            Get deal on {shortStore}
          </a>
          <button
            type="button"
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
})

const DealsPageCard = memo(function DealsPageCard({ deal, getGameActions }) {
  const candidates = useMemo(
    () => (deal ? buildCardImageCandidates({ steamAppId: deal.steamAppId, image: deal.image }) : []),
    [deal]
  )

  if (!deal || !deal.itadId) return null

  const resolvedStore = formatStoreName(deal.shop?.name || 'PC Store')
  const shortStore = formatShortStoreName(deal.shop?.name || 'PC Store')
  const salePrice = Number(deal.price || 0)
  const regularPrice = Number(deal.regular || 0)
  const expiryLabel = formatShortDealTime(deal.expiry)
  const isUrgent = Boolean(expiryLabel && /left/i.test(expiryLabel))
  const displayTitle = formatDealTitle(deal.title) || deal.title || 'Game'
  const finalDealUrl = deal.directUrl || deal.url || '#'
  const { badges, tooltip: badgesTooltip } = selectDealBadges(deal)
  const actions = resolveDealActions(deal, resolvedStore, finalDealUrl, getGameActions)

  return (
    <article className="dl-card" data-testid="deal-card">
      <div className="dl-card__art">
        <DealArtwork
          title={displayTitle}
          candidates={candidates}
          resetKey={`${deal.itadId}|${deal.steamAppId || ''}|${deal.image || ''}`}
        />
        <div className="dl-card__fade" aria-hidden="true" />

        <div className="dl-card__bt" title={badgesTooltip || undefined}>
          {badges.map((b) => {
            if (b.type === 'discount') {
              return (
                <span key="discount" className="dl-off">
                  {b.label}
                </span>
              )
            }
            if (b.type === 'record') {
              return (
                <span key="record" className="dl-tg dl-tg--lw">
                  <FlameIcon gradient={false} size={11} aria-hidden="true" />
                  <span>LOWEST</span>
                </span>
              )
            }
            if (b.type === 'top-pick') {
              return (
                <span key="top-pick" className="dl-tg dl-tg--pk">
                  ★ PICK
                </span>
              )
            }
            return (
              <span key={b.label} className="dl-tg dl-tg--tier">
                {b.label}
              </span>
            )
          })}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            if (!actions.owned) actions.onToggleWishlist()
          }}
          disabled={actions.owned}
          className={`dl-ib dl-ib--hr ${actions.wishlisted ? 'is-on' : ''} ${actions.owned ? 'is-disabled' : ''}`}
          aria-pressed={Boolean(actions.wishlisted)}
          aria-disabled={Boolean(actions.owned)}
          aria-label={
            actions.owned
              ? `${deal.title} is in your library`
              : actions.wishlisted
                ? `Remove ${deal.title} from wishlist`
                : `Add ${deal.title} to wishlist`
          }
          title={
            actions.owned
              ? 'In Library (Owned)'
              : actions.wishlisted
                ? 'In Wishlist'
                : 'Add to Wishlist'
          }
        >
          <HeartIcon size={18} active={actions.wishlisted} />
        </button>
      </div>

      <div className="dl-card__info">
        <h3 className="dl-card__title" title={deal.title} aria-label={deal.title}>
          {displayTitle}
        </h3>

        <div className="dl-mt">
          <span className="dl-st" title={resolvedStore}>
            {shortStore}
          </span>
          {deal.reviewPercent != null ? (
            <span className="dl-rt">★ {deal.reviewPercent}%</span>
          ) : deal.metacritic != null ? (
            <span className="dl-rt">MC {deal.metacritic}</span>
          ) : null}
          {expiryLabel && (
            <span className={`dl-tm ${isUrgent ? 'dl-tm--urgent' : ''}`}>{expiryLabel}</span>
          )}
        </div>

        <div className="dl-pc">
          <b>{formatDealPrice(salePrice)}</b>
          {regularPrice > salePrice && <s>{formatDealPrice(regularPrice)}</s>}
        </div>

        <div className="dl-ac">
          <a
            href={finalDealUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="dl-gd"
            aria-label={`Get deal for ${deal.title} (opens in new tab)`}
            onClick={(e) => {
              if (!finalDealUrl || finalDealUrl === '#') e.preventDefault()
            }}
          >
            Get deal
            <span className="sr-only"> (opens in new tab)</span>
          </a>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              actions.onToggleOwned()
            }}
            className={`dl-ib dl-ib--owned ${actions.owned ? 'is-on' : ''}`}
            aria-pressed={Boolean(actions.owned)}
            aria-label={actions.owned ? `Remove ${deal.title} from owned` : `Mark ${deal.title} as owned`}
            title={actions.owned ? 'Owned in Library' : 'I own this'}
          >
            <CheckIcon size={18} strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </article>
  )
})

function DealsSkeletonCard() {
  return (
    <article className="dl-card" aria-hidden="true">
      <div className="dl-card__art">
        <SkeletonBlock width="100%" height="100%" radius="0" />
      </div>
      <div className="dl-card__info">
        <SkeletonBlock width="84%" height="16px" radius="6px" style={{ marginTop: 4 }} />
        <SkeletonBlock width="58%" height="16px" radius="6px" />
        <div className="dl-mt">
          <SkeletonBlock width="52px" height="22px" radius="8px" />
          <SkeletonBlock width="42px" height="16px" radius="6px" />
          <SkeletonBlock width="64px" height="16px" radius="6px" style={{ marginLeft: 'auto' }} />
        </div>
        <SkeletonBlock width="104px" height="26px" radius="8px" />
        <div className="dl-ac">
          <SkeletonBlock width="100%" height="44px" radius="12px" />
          <SkeletonBlock width="44px" height="44px" radius="999px" style={{ flex: 'none' }} />
        </div>
      </div>
    </article>
  )
}

export default function Deals({ getGameActions, onAvailabilityChange, onNavigate }) {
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
    if (Array.isArray(stores) && stores.length > 0) {
      return stores.map((s) => ({
        id: String(s.id),
        label: formatShortStoreName(s.name) || formatStoreName(s.name),
      }))
    }
    return [
      { id: '61', label: 'Steam' },
      { id: '16', label: 'Epic' },
      { id: '52', label: 'EA' },
      { id: '48', label: 'Microsoft' },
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

  const featuredTopPick = useMemo(() => {
    if (!Array.isArray(allDeals)) return null
    return allDeals.find((d) => d && d.topPick) || null
  }, [allDeals])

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
            {headerSubtitle && (
              <p className="dl-updated" role={isStale ? 'status' : undefined}>
                {headerSubtitle}
              </p>
            )}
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
        {!loading && !searchQuery && featuredTopPick && safePage === 1 && (
          <DealsHeroCard deal={featuredTopPick} getGameActions={getGameActions} />
        )}

        {/* Filters Panel */}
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

          <div className="dl-g">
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

            <span className="dl-divider" aria-hidden="true" />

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
                <DealsSkeletonCard key={`skel-${i}`} />
              ))
            : pagedDeals.map((deal) => (
                <DealsPageCard
                  key={deal.itadId}
                  deal={deal}
                  getGameActions={getGameActions}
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
