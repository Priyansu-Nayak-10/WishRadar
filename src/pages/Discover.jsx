import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import '../styles/discoverPage.css'
import '../styles/searchResults.css'
import {
  getNextSlideIndex,
  getPrevSlideTarget,
  normalizeActiveDotIndex,
  isCloneIndex,
} from '../lib/carouselLoop'
import { searchGamesMulti } from '../lib/discoverApi'
import { loadSnapshot } from '../lib/snapshots'
import { rawgImage } from '../lib/rawgImage'
import { useNow } from '../lib/nowStore'
import { cleanNewsText, fetchNewsSnapshot, formatNewsRelativeTime, readNewsCache, writeNewsCache } from '../lib/newsHelpers'
import { useDelayedLoading } from '../hooks/useDelayedLoading'
import TopDeals from '../components/TopDeals'
import PopularGamesSection from '../components/PopularGamesSection'
import ComingSoonSection from '../components/ComingSoonSection'
import SaleBanner from '../components/SaleBanner'
import SafeImage from '../components/SafeImage'
import TimeLeft from '../components/TimeLeft'
import CarouselDots from '../components/CarouselDots'
import SearchResultsView from '../components/SearchResultsView'
import HeroErrorBoundary from '../components/HeroErrorBoundary'
import {
  FreeGamesListSkeleton,
  HeroSkeleton,
  HomeNewsSkeleton,
} from '../components/Skeleton'
import {
  formatStoreName,
  formatDealPrice,
  formatDealExpiry,
  getDealImageUrl,
  selectHeroDeals,
  useDeals,
} from '../lib/dealsData'
import {
  cleanTitle,
  formatTimeLeft,
  formatWorthInr,
  isMetaQuestItem,
  isMobile,
  mergeFreeSources,
  normalizeStore,
} from '../lib/freeGames'
import { wishRadarArt } from '../assets/art'

function formatDate(value) {
  if (!value || value === 'TBA') return 'Release date TBA'
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return 'Release date TBA'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

// HeroErrorBoundary extracted to src/components/HeroErrorBoundary.jsx

export function HomeRedesign({
  deals,
  dealsLoading,
  dealsError,
  freeGames,
  featuredFreeGames = [],
  freeGamesLoading = false,
  freeGamesError = false,
  onRetryFreeGames,
  upcomingGames,
  news,
  newsLoading,
  newsError = false,
  onRetryNews,
  newsUpdatedAt: _newsUpdatedAt,
  onNavigate,
  getGameActions,
  searchSubmitted: _searchSubmitted,
  searchLoading: _searchLoading,
  searchError: _searchError,
  searchTerm: _searchTerm,
  searchResults: _searchResults,
  session: _session,
  wishlist: _wishlist = [],
  onOpenGameDetail,
}) {
  const [heroIndex, setHeroIndex] = useState(0)
  const heroCarouselRef = useRef(null)
  const heroIndexRef = useRef(0)
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [isTouching, setIsTouching] = useState(false)
  const [isTabHidden, setIsTabHidden] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  )
  const now = useNow()

  const showFreeSkeleton = useDelayedLoading(freeGamesLoading, featuredFreeGames.length > 0, 150)
  const showNewsSkeleton = useDelayedLoading(newsLoading, (news?.length || 0) > 0, 150)

  const newsPanelRef = useRef(null)
  const [newsPanelHeight, setNewsPanelHeight] = useState(null)

  // Listen to prefers-reduced-motion and tab visibility changes
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const handleMotion = (e) => setReducedMotion(e.matches)
    mediaQuery.addEventListener?.('change', handleMotion)

    const handleVisibility = () => {
      setIsTabHidden(document.visibilityState === 'hidden')
    }
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      mediaQuery.removeEventListener?.('change', handleMotion)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  // Build the 5 normalized hero slides: [deal #1, free, deal #2, deal #3, upcoming]
  const heroSlides = useMemo(() => {
    try {
      if (!Array.isArray(deals) || deals.length === 0) return []

      const heroDeals = selectHeroDeals(deals, 3)
      if (!Array.isArray(heroDeals) || heroDeals.length === 0) return []

      const slides = []
      let nextDealIdx = 0

      const makeDealSlide = (deal, idPrefix = 'deal') => {
        if (!deal || typeof deal !== 'object' || !deal.title) return null
        const dealID = String(deal.itadId || idPrefix)
        const store = formatStoreName(deal.shop?.name || 'PC Store')
        const salePrice = Number(deal.price || 0)
        const regularPrice = Number(deal.regular || 0)
        const savings = Math.max(0, Math.round(Number(deal.cut || 0)))

        return {
          id: `${idPrefix}-${dealID}`,
          type: 'deal',
          title: deal.title,
          imageUrl: getDealImageUrl(deal) || '',
          steamAppID: deal.steamAppId ? String(deal.steamAppId) : null,
          badgeText: 'TOP DEAL',
          subtitle: store,
          countdownEnd: deal.expiry || '',
          price: {
            sale: Number.isFinite(salePrice) ? salePrice : 0,
            regular: Number.isFinite(regularPrice) ? regularPrice : 0,
            savings: Number.isFinite(savings) ? savings : 0,
          },
          actionLabel: 'View deal',
          actionUrl: deal.directUrl || deal.url || '#',
          isExternal: true,
          store,
          rawItem: deal,
        }
      }

      // 1. Deal #1
      if (heroDeals[nextDealIdx]) {
        const slide = makeDealSlide(heroDeals[nextDealIdx], 'deal-1')
        if (slide) slides.push(slide)
        nextDealIdx++
      }

      // 2. Free game (or 4th deal fallback)
      const activeFreeGames = freeGames.filter((game) => {
        if (!game || typeof game !== 'object' || !game.title) return false
        if (isMetaQuestItem(game)) return false
        const thumb = game.image || game.thumbnail
        return Boolean(thumb && thumb.trim())
      })

      const chosenFree = activeFreeGames[0]
      if (chosenFree && chosenFree.title) {
        const cleanedFreeTitle = cleanTitle(chosenFree.title)
        const freeStore = normalizeStore(chosenFree)
        slides.push({
          id: `free-${chosenFree.id || 'giveaway'}`,
          type: 'free',
          title: cleanedFreeTitle,
          imageUrl: chosenFree.image || chosenFree.thumbnail || '',
          badgeText: 'FREE NOW',
          subtitle: freeStore !== 'Other' ? `${freeStore} · PC` : (chosenFree.platforms || 'PC / DRM-Free'),
          countdownEnd: chosenFree.end_date || chosenFree.endDate || '',
          actionLabel: 'Claim now',
          actionUrl: chosenFree.open_giveaway_url || chosenFree.url || chosenFree.gamerpower_url || 'https://www.gamerpower.com',
          isExternal: true,
          store: freeStore !== 'Other' ? freeStore : 'Giveaway',
          rawItem: chosenFree,
        })
      } else if (heroDeals[3]) {
        const slide = makeDealSlide(heroDeals[3], 'deal-fallback-free')
        if (slide) slides.push(slide)
      }

      // 3. Deal #2
      if (heroDeals[nextDealIdx]) {
        const slide = makeDealSlide(heroDeals[nextDealIdx], 'deal-2')
        if (slide) slides.push(slide)
        nextDealIdx++
      }

      // 4. Deal #3
      if (heroDeals[nextDealIdx]) {
        const slide = makeDealSlide(heroDeals[nextDealIdx], 'deal-3')
        if (slide) slides.push(slide)
        nextDealIdx++
      }

      // 5. Upcoming release (or 4th/5th deal fallback)
      const validUpcoming = (Array.isArray(upcomingGames) ? upcomingGames : [])
        .filter((game) => game && typeof game === 'object' && !isMetaQuestItem(game) && game.title && game.image && game.image.trim())
        .sort((a, b) => {
          const timeA = a.startDate ? new Date(a.startDate).getTime() : Infinity
          const timeB = b.startDate ? new Date(b.startDate).getTime() : Infinity
          return (Number.isNaN(timeA) ? Infinity : timeA) - (Number.isNaN(timeB) ? Infinity : timeB)
        })

      const chosenUpcoming = validUpcoming[0]
      if (chosenUpcoming && chosenUpcoming.title) {
        const releaseStr = formatDate(chosenUpcoming.startDate ? String(chosenUpcoming.startDate).slice(0, 10) : '')
        slides.push({
          id: `upcoming-${chosenUpcoming.id || 'upcoming'}`,
          type: 'upcoming',
          title: chosenUpcoming.title,
          imageUrl: chosenUpcoming.image || '',
          badgeText: 'COMING SOON',
          subtitle: releaseStr ? `Coming ${releaseStr}` : 'Coming Soon',
          actionLabel: 'Add to wishlist',
          actionUrl:
            chosenUpcoming.slug && !/^[0-9a-f-]{30,}$/i.test(chosenUpcoming.slug)
              ? `https://store.epicgames.com/p/${chosenUpcoming.slug}`
              : `https://store.epicgames.com/browse?q=${encodeURIComponent(chosenUpcoming.title || '')}`,
          isExternal: false,
          store: 'Epic Games Store',
          rawItem: chosenUpcoming,
        })
      } else if (heroDeals[nextDealIdx] || heroDeals[4]) {
        const fallbackDeal = heroDeals[nextDealIdx] || heroDeals[4]
        const slide = makeDealSlide(fallbackDeal, 'deal-fallback-upcoming')
        if (slide) slides.push(slide)
      }

      return slides
    } catch (err) {
      if (import.meta.env?.DEV) {
        console.error('Error normalizing heroSlides:', err)
      }
      return []
    }
  }, [deals, freeGames, upcomingGames])

  const showHeroSkeleton = useDelayedLoading(dealsLoading, heroSlides.length > 0, 150)

  // Append a clone of the first slide at the end for seamless forward looping
  const displaySlides = useMemo(() => {
    if (!heroSlides.length || heroSlides.length <= 1) return heroSlides
    const first = heroSlides[0]
    const clone = {
      ...first,
      id: `${first.id}-clone`,
      isClone: true,
    }
    return [...heroSlides, clone]
  }, [heroSlides])

  const isPaused = isHovered || isFocused || isTouching || isTabHidden || reducedMotion

  const resetToFirstSlide = useCallback(() => {
    const carousel = heroCarouselRef.current
    if (!carousel) return
    carousel.style.scrollSnapType = 'none'
    carousel.style.scrollBehavior = 'auto'
    if (typeof carousel.scrollTo === 'function') {
      carousel.scrollTo({ left: 0, behavior: 'instant' })
    }
    carousel.scrollLeft = 0
    heroIndexRef.current = 0
    setHeroIndex(0)
    requestAnimationFrame(() => {
      if (carousel) {
        carousel.style.scrollSnapType = ''
        carousel.style.scrollBehavior = ''
      }
    })
  }, [])

  const goToNext = useCallback(() => {
    const carousel = heroCarouselRef.current
    const count = heroSlides.length
    if (!carousel || count < 2) return
    const current = heroIndexRef.current
    const next = getNextSlideIndex(current, count)
    heroIndexRef.current = next
    setHeroIndex(next)
    const leftPos = next * carousel.clientWidth

    if (reducedMotion) {
      if (isCloneIndex(next, count)) {
        resetToFirstSlide()
      } else {
        carousel.scrollLeft = leftPos
      }
      return
    }

    if (typeof carousel.scrollTo === 'function') {
      carousel.scrollTo({ left: leftPos, behavior: 'smooth' })
    } else {
      carousel.scrollLeft = leftPos
    }

    if (isCloneIndex(next, count)) {
      let settled = false
      const onScrollSettled = () => {
        if (settled) return
        settled = true
        carousel.removeEventListener('scrollend', onScrollSettled)
        resetToFirstSlide()
      }
      carousel.addEventListener('scrollend', onScrollSettled, { once: true })
      window.setTimeout(onScrollSettled, 700)
    }
  }, [heroSlides.length, reducedMotion, resetToFirstSlide])

  const goToPrev = useCallback(() => {
    const carousel = heroCarouselRef.current
    const count = heroSlides.length
    if (!carousel || count < 2) return
    const current = heroIndexRef.current
    const target = getPrevSlideTarget(current, count)

    if (target.jumpTo !== null) {
      carousel.style.scrollSnapType = 'none'
      carousel.style.scrollBehavior = 'auto'
      carousel.scrollLeft = target.jumpTo * carousel.clientWidth
      heroIndexRef.current = target.jumpTo

      requestAnimationFrame(() => {
        if (!carousel) return
        carousel.style.scrollSnapType = ''
        carousel.style.scrollBehavior = ''
        heroIndexRef.current = target.scrollTo
        setHeroIndex(target.scrollTo)
        if (reducedMotion) {
          carousel.scrollLeft = target.scrollTo * carousel.clientWidth
        } else if (typeof carousel.scrollTo === 'function') {
          carousel.scrollTo({
            left: target.scrollTo * carousel.clientWidth,
            behavior: 'smooth',
          })
        } else {
          carousel.scrollLeft = target.scrollTo * carousel.clientWidth
        }
      })
    } else {
      heroIndexRef.current = target.scrollTo
      setHeroIndex(target.scrollTo)
      if (reducedMotion) {
        carousel.scrollLeft = target.scrollTo * carousel.clientWidth
      } else if (typeof carousel.scrollTo === 'function') {
        carousel.scrollTo({
          left: target.scrollTo * carousel.clientWidth,
          behavior: 'smooth',
        })
      } else {
        carousel.scrollLeft = target.scrollTo * carousel.clientWidth
      }
    }
  }, [heroSlides.length, reducedMotion])

  const goToHero = useCallback((targetIndex) => {
    const carousel = heroCarouselRef.current
    const count = heroSlides.length
    if (!carousel || !count) return
    const safe = normalizeActiveDotIndex(targetIndex, count)
    heroIndexRef.current = safe
    setHeroIndex(safe)
    if (reducedMotion) {
      carousel.scrollLeft = safe * carousel.clientWidth
    } else if (typeof carousel.scrollTo === 'function') {
      carousel.scrollTo({
        left: safe * carousel.clientWidth,
        behavior: 'smooth',
      })
    } else {
      carousel.scrollLeft = safe * carousel.clientWidth
    }
  }, [heroSlides.length, reducedMotion])

  // Autoplay every 6s, always moving forward smoothly
  useEffect(() => {
    const count = heroSlides.length
    if (!heroCarouselRef.current || isPaused || count < 2) return undefined

    const timer = window.setInterval(() => {
      goToNext()
    }, 6000)

    return () => window.clearInterval(timer)
  }, [heroSlides.length, isPaused, goToNext])

  // Sync heroIndex with actual scroll position
  useEffect(() => {
    const carousel = heroCarouselRef.current
    const count = heroSlides.length
    if (!carousel || typeof IntersectionObserver === 'undefined' || count < 2) return undefined

    const slideElements = carousel.querySelectorAll('.home-hero-slide')
    if (!slideElements.length) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const index = Number(entry.target.getAttribute('data-slide-index'))
            if (!Number.isNaN(index)) {
              if (isCloneIndex(index, count)) {
                heroIndexRef.current = 0
                setHeroIndex(0)
                let settled = false
                const onScrollSettled = () => {
                  if (settled) return
                  settled = true
                  carousel.removeEventListener('scrollend', onScrollSettled)
                  resetToFirstSlide()
                }
                carousel.addEventListener('scrollend', onScrollSettled, { once: true })
                window.setTimeout(onScrollSettled, 700)
              } else if (heroIndexRef.current !== index) {
                heroIndexRef.current = index
                setHeroIndex(index)
              }
            }
          }
        }
      },
      { root: carousel, threshold: 0.55 }
    )

    slideElements.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [displaySlides, heroSlides.length, resetToFirstSlide])

  function handleKeyDown(event) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      goToPrev()
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      goToNext()
    }
  }

  useEffect(() => {
    const panel = newsPanelRef.current
    if (!panel || typeof ResizeObserver === 'undefined') return undefined

    const syncPanelHeight = () => setNewsPanelHeight(Math.ceil(panel.getBoundingClientRect().height))
    const observer = new ResizeObserver(syncPanelHeight)
    syncPanelHeight()
    observer.observe(panel)
    return () => observer.disconnect()
  }, [])

  const matchedNewsPanelStyle = newsPanelHeight
    ? { '--home-news-panel-height': `${newsPanelHeight}px` }
    : undefined

  return (
    <div className="discover-page home-redesign">
      <section className="home-feature-grid">
        <HeroErrorBoundary>
        <div
          className="home-hero-wrap"
          role="region"
          aria-roledescription="carousel"
          aria-label="Featured deals and games"
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onFocusCapture={() => setIsFocused(true)}
          onBlurCapture={() => setIsFocused(false)}
          onTouchStart={() => setIsTouching(true)}
          onTouchEnd={() => setIsTouching(false)}
        >
          {dealsError && !heroSlides.length ? (
            <div className="home-hero-error">
              <p className="discover-error" role="alert">Could not load featured deals right now.</p>
            </div>
          ) : showHeroSkeleton ? (
            <HeroSkeleton />
          ) : heroSlides.length > 0 ? (
            <>
              <div
                className="home-hero-carousel"
                id="home-hero-carousel"
                ref={heroCarouselRef}
              >
                {displaySlides.map((slide, index) => {
                  const isClone = Boolean(slide.isClone)
                  const isActive = isClone ? heroIndex === heroSlides.length : heroIndex === index
                  const upcomingActions =
                    slide.type === 'upcoming' && getGameActions
                      ? getGameActions({
                          title: slide.title,
                          platform: slide.store || 'Epic Games Store',
                          image: slide.imageUrl,
                          source: 'upcoming',
                          sourceId: slide.rawItem?.id || slide.id,
                        })
                      : null

                  return (
                    <article
                      className="home-hero-slide"
                      key={slide.id}
                      data-slide-index={index}
                      role="group"
                      aria-roledescription="slide"
                      aria-label={`${normalizeActiveDotIndex(index, heroSlides.length) + 1} of ${heroSlides.length}`}
                      aria-hidden={isClone || !isActive}
                      inert={isClone ? '' : undefined}
                    >
                      <SafeImage
                        src={rawgImage(slide.imageUrl, 640)}
                        steamAppID={slide.steamAppID}
                        alt={slide.title}
                        loading={index === 0 && !isClone ? 'eager' : 'lazy'}
                        fetchPriority={index === 0 && !isClone ? 'high' : undefined}
                        decoding={index === 0 && !isClone ? 'sync' : 'async'}
                        className="home-hero-bg"
                      />
                      <div className="home-hero-overlay" />
                      <div className="home-hero-copy">
                        <span
                          className={`wr-badge ${
                            slide.type === 'deal'
                              ? 'wr-badge--discount'
                              : slide.type === 'free'
                              ? 'wr-badge--free'
                              : 'wr-badge--release'
                          }`}
                        >
                          {slide.type === 'deal'
                            ? 'Top deal'
                            : slide.type === 'free'
                            ? 'Free now'
                            : 'Coming Next'}
                        </span>
                        {!isClone && index === normalizeActiveDotIndex(heroIndex, heroSlides.length) ? (
                          <h1>{slide.title}</h1>
                        ) : (
                          <h2>{slide.title}</h2>
                        )}

                        {slide.type === 'deal' && slide.price && (
                          <div className="home-hero-info">
                            {slide.price.savings > 0 && (
                              <span className="wr-badge wr-badge--discount">
                                -{slide.price.savings}%
                              </span>
                            )}
                            <strong className="wr-price-sale home-hero-sale-price">
                              {formatDealPrice(slide.price.sale)}
                            </strong>
                            {slide.price.regular > slide.price.sale && (
                              <del className="wr-price-old">
                                {formatDealPrice(slide.price.regular)}
                              </del>
                            )}
                            {slide.store && (
                              <span className="wr-store-chip">{slide.store}</span>
                            )}
                            {slide.countdownEnd && formatDealExpiry(slide.countdownEnd, now) && (
                              <TimeLeft
                                endDate={slide.countdownEnd}
                                label={formatDealExpiry(slide.countdownEnd, now)}
                                now={now}
                              />
                            )}
                          </div>
                        )}

                        {slide.type === 'free' && (() => {
                          const freeWorth = formatWorthInr(
                            slide.rawItem?.worth || slide.rawItem?.worthInr
                          )
                          const freeEnd = slide.countdownEnd || null
                          return (
                            <div className="home-hero-info">
                              <span className="home-hero-free-price">Free</span>
                              {freeWorth && <del className="wr-price-old">{freeWorth}</del>}
                              {slide.store && (
                                <span className="wr-store-chip">{slide.store}</span>
                              )}
                              <TimeLeft
                                endDate={freeEnd}
                                label={freeEnd ? formatTimeLeft(freeEnd, now).text : 'Limited time'}
                                now={now}
                              />
                            </div>
                          )
                        })()}

                        {slide.type === 'upcoming' && (
                          <div className="home-hero-info">
                            <span className="home-hero-date">{slide.subtitle}</span>
                            {slide.store && (
                              <span className="wr-store-chip">{slide.store}</span>
                            )}
                          </div>
                        )}

                        <div className="home-hero-action-row">
                          {slide.type === 'deal' && (
                            <a
                              href={slide.actionUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="wr-cta home-hero-cta"
                              tabIndex={isActive && !isClone ? 0 : -1}
                            >
                              {slide.actionLabel}
                            </a>
                          )}

                          {slide.type === 'free' && (
                            <a
                              href={slide.actionUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="wr-cta home-hero-cta"
                              tabIndex={isActive && !isClone ? 0 : -1}
                            >
                              {slide.actionLabel}
                            </a>
                          )}

                          {slide.type === 'upcoming' && (
                            upcomingActions ? (
                              <button
                                type="button"
                                className={`wr-cta home-hero-cta ${upcomingActions.wishlisted ? 'is-on' : ''} ${upcomingActions.owned ? 'is-disabled' : ''}`}
                                tabIndex={isActive && !isClone ? 0 : -1}
                                onClick={() => {
                                  if (!upcomingActions.owned) upcomingActions.onToggleWishlist()
                                }}
                                disabled={upcomingActions.owned}
                                aria-disabled={upcomingActions.owned}
                              >
                                {upcomingActions.owned ? 'In Library' : upcomingActions.wishlisted ? 'In Wishlist' : 'Add to wishlist'}
                              </button>
                            ) : (
                              <a
                                href={slide.actionUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="wr-cta home-hero-cta"
                                tabIndex={isActive && !isClone ? 0 : -1}
                              >
                                View details
                              </a>
                            )
                          )}
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>

              <CarouselDots
                slides={heroSlides}
                activeIndex={normalizeActiveDotIndex(heroIndex, heroSlides.length)}
                onSelect={(index) => goToHero(index)}
                ariaLabel="Featured slides"
              />

              <div className="sr-only" aria-live={isPaused ? 'polite' : 'off'}>
                Slide {normalizeActiveDotIndex(heroIndex, heroSlides.length) + 1} of {heroSlides.length}: {heroSlides[normalizeActiveDotIndex(heroIndex, heroSlides.length)]?.title}
              </div>
            </>
          ) : showHeroSkeleton ? (
            <HeroSkeleton />
          ) : null}
        </div>
        </HeroErrorBoundary>

        <aside className="home-feature-side home-feature-side--free">
          <section className="home-side-card">
            <div className="home-side-card__header">
              <div>
                <p className="wr-eyebrow">Limited time</p>
                <h2 className="wr-heading">
                  Free <em>Games</em>
                </h2>
              </div>
              <button
                type="button"
                className="home-side-card__view-all"
                onClick={() => onNavigate('free')}
              >
                View all
              </button>
            </div>
            {featuredFreeGames.filter((g) => !isMetaQuestItem(g)).length > 0 ? (
              <div className="home-feature-free-list">
                {featuredFreeGames.filter((g) => !isMetaQuestItem(g)).map((game, idx) => {
                    const rawTitle = game.title || game.name || 'Free Game'
                    const cleaned = cleanTitle(rawTitle) || 'Free Game'
                    const endDate = game.end_date || game.endDate || null
                    const timeLabel = endDate ? formatTimeLeft(endDate, now).text : 'Limited time'
                    return (
                      <a
                        key={game.id || cleaned || idx}
                        href={game.open_giveaway_url || game.gamerpower_url || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="home-feature-free"
                      >
                        {game.thumbnail || game.image ? (
                          <SafeImage
                            src={game.thumbnail || game.image}
                            alt={cleaned}
                            width={72}
                            height={54}
                            fallbackText={cleaned.slice(0, 1)}
                          />
                        ) : (
                          <div className="lr-art-fallback">FREE GAME</div>
                        )}
                        <span className="home-feature-free__copy">
                          <strong>{cleaned}</strong>
                          <TimeLeft endDate={endDate} label={timeLabel} now={now} />
                        </span>
                      </a>
                    )
                  })}
              </div>
            ) : showFreeSkeleton ? (
              <FreeGamesListSkeleton count={5} />
            ) : freeGamesError ? (
              <div className="home-side-card__status" role="alert">
                <p>Could not load free games right now.</p>
                <button
                  type="button"
                  className="lr-button lr-button--ghost"
                  onClick={() => onRetryFreeGames?.()}
                >
                  Retry
                </button>
              </div>
            ) : (
              <p className="home-side-card__status">No free games right now</p>
            )}
          </section>
        </aside>
      </section>

      <TopDeals getGameActions={getGameActions} onNavigate={onNavigate} onOpenGameDetail={onOpenGameDetail} />

      <SaleBanner onOpenSales={() => onNavigate('sales')} />

      <PopularGamesSection
        deals={deals}
        getGameActions={getGameActions}
        onNavigate={onNavigate}
        onOpenGameDetail={onOpenGameDetail}
      />

      <ComingSoonSection
        deals={deals}
        freeGames={freeGames}
        getGameActions={getGameActions}
        onNavigate={onNavigate}
        onOpenGameDetail={onOpenGameDetail}
      />

      <section className="discover-section home-news-grid" ref={newsPanelRef}>
        <div className="lr-section-heading">
          <div className="lr-section-heading__copy">
            <span className="lr-section-heading__kicker">LATEST FROM THE INDUSTRY</span>
            <h2>Latest <strong>News</strong></h2>
          </div>
          <button type="button" className="lr-button lr-button--ghost" onClick={() => onNavigate('news')}>View All</button>
        </div>
        {showNewsSkeleton ? (
          <HomeNewsSkeleton />
        ) : newsError && (news?.length || 0) === 0 ? (
          <div className="home-side-card__status" role="alert">
            <p>Could not load gaming news right now.</p>
            <button
              type="button"
              className="lr-button lr-button--ghost"
              onClick={() => onRetryNews?.()}
            >
              Retry
            </button>
          </div>
        ) : (news?.length || 0) > 0 ? (
          <div className="home-news-layout">
            <article className="home-news-feature">
              {news[0].image ? (
                <SafeImage
                  src={news[0].image}
                  alt={cleanNewsText(news[0].title)}
                  fallbackText="RADAR"
                />
              ) : (
                <div className="lr-art-fallback">RADAR</div>
              )}
              <div>
                <span>{news[0].source} {'\u00b7'} {formatNewsRelativeTime(news[0].publishedAt)}</span>
                <h3>{cleanNewsText(news[0].title)}</h3>
                <a href={news[0].link} target="_blank" rel="noopener noreferrer" className="lr-button lr-button--ghost">Read Full Story</a>
              </div>
            </article>
            <div className="home-news-small">
              {news.slice(1, 3).map((article) => {
                const headline = cleanNewsText(article.title)
                return (
                  <article key={article.id || article.link}>
                    {article.image ? (
                      <SafeImage
                        src={article.image}
                        alt={headline}
                        fallbackText="RADAR"
                      />
                    ) : (
                      <div className="lr-art-fallback">RADAR</div>
                    )}
                    <div><span>{article.source} {'\u00b7'} {formatNewsRelativeTime(article.publishedAt)}</span><h3>{headline}</h3></div>
                    <a href={article.link} target="_blank" rel="noopener noreferrer" aria-label={`Read ${headline}`} />
                  </article>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="lr-empty">No recent stories are available.</div>
        )}
      </section>

      <button
        type="button"
        className="home-promo-banner"
        style={matchedNewsPanelStyle}
        onClick={() => onNavigate('account')}
      >
          {wishRadarArt.promo.src ? <img src={wishRadarArt.promo.src} alt={wishRadarArt.promo.alt} loading="lazy" /> : <span className="home-promo-radar" aria-hidden="true" />}
          <span><small>WISHRADAR ALERTS</small><strong>Connect Telegram, never miss a free game</strong><em>Connect Telegram</em></span>
      </button>
    </div>
  )
}

export default function Discover({
  _library,
  wishlist,
  session,
  getGameActions,
  onNavigate,
  isSearchPage = false,
  searchQuery = '',
  searchCategory = 'All',
  onSearchChange,
  onOpenGameDetail,
}) {
  const {
    deals,
    free: itadFreeGames,
    loading: dealsLoading,
    error: dealsError,
  } = useDeals()

  const cachedHomeNews = useMemo(() => readNewsCache(), [])
  const initialHomeNews = useMemo(() => {
    const articles = Array.isArray(cachedHomeNews?.articles) ? cachedHomeNews.articles : []
    return articles.filter((article) => !article.sponsored && article.title && article.link).slice(0, 3)
  }, [cachedHomeNews])

  const [news, setNews] = useState(initialHomeNews)
  const [newsUpdatedAt, setNewsUpdatedAt] = useState(cachedHomeNews?.generatedAt || '')
  const [newsLoading, setNewsLoading] = useState(initialHomeNews.length === 0)
  const [newsError, setNewsError] = useState(false)

  // Search state
  const [searchTerm, setSearchTerm] = useState(searchQuery || '')
  const [activePlatform, setActivePlatform] = useState(searchCategory || 'All')
  const [searchResults, setSearchResults] = useState([])
  const [searchError, setSearchError] = useState('')
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchSubmitted, setSearchSubmitted] = useState(Boolean(isSearchPage && searchQuery))

  const [_sectionCounts, setSectionCounts] = useState({
    free: 0,
    deals: 0,
    always: 0,
    coming: 0,
  })
  const [initialFreeCache] = useState(() => {
    try {
      if (typeof window === 'undefined' || !window.sessionStorage) return null
      const raw = window.sessionStorage.getItem('wishradar_home_free_v1')
      if (!raw) return null
      const parsed = JSON.parse(raw)
      if (!parsed || Date.now() - (parsed.time || 0) > 10 * 60 * 1000) return null
      return parsed
    } catch {
      return null
    }
  })

  const [gamerPowerGames, setGamerPowerGames] = useState(initialFreeCache?.gpGames || [])
  const [epicCurrentGames, setEpicCurrentGames] = useState(initialFreeCache?.epicCurrent || [])
  const [upcomingGames, setUpcomingGames] = useState(initialFreeCache?.epicUpcoming || [])
  const [freeGamesLoading, setFreeGamesLoading] = useState(!initialFreeCache)
  const [freeGamesError, setFreeGamesError] = useState(false)

  const freeGames = useMemo(() => {
    return mergeFreeSources({
      epicItems: epicCurrentGames,
      gamerPowerItems: gamerPowerGames,
      itadFreeItems: itadFreeGames,
    })
  }, [epicCurrentGames, gamerPowerGames, itadFreeGames])

  const featuredFreeGames = useMemo(() => {
    return (Array.isArray(freeGames) ? freeGames : [])
      .filter((game) => game && !isMobile(game))
      .slice(0, 5)
  }, [freeGames])

  async function loadNews({ refresh = false } = {}) {
    setNewsLoading((prev) => (news.length === 0 ? true : prev))
    setNewsError(false)
    try {
      const data = await fetchNewsSnapshot({ refresh })
      setNewsUpdatedAt(data.generatedAt || '')
      const stories = Array.isArray(data.articles) ? data.articles : []
      const top3 = stories
        .filter((article) => !article.sponsored && article.title && article.link)
        .slice(0, 3)
      setNews(top3)
      if (stories.length > 0) {
        writeNewsCache({ articles: stories, generatedAt: data.generatedAt || '' })
      }
    } catch {
      if (news.length === 0) {
        setNews([])
        setNewsError(true)
      }
    } finally {
      setNewsLoading(false)
    }
  }

  const loadNewsRef = useRef(loadNews)
  useEffect(() => {
    loadNewsRef.current = loadNews
  })

  useEffect(() => {
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) loadNewsRef.current?.()
    })
    return () => {
      cancelled = true
    }
  }, [])

  const searchAbortRef = useRef(null)
  const searchGames = useCallback(async (event, queryParam, platformParam) => {
    if (event?.preventDefault) event.preventDefault()
    const query = (queryParam !== undefined ? queryParam : searchTerm).trim()
    const platform = platformParam !== undefined ? platformParam : activePlatform
    if (!query) return

    if (searchAbortRef.current) searchAbortRef.current.abort()
    const controller = new AbortController()
    searchAbortRef.current = controller

    setSearchSubmitted(true)
    setSearchLoading(true)
    setSearchError('')
    try {
      const results = await searchGamesMulti(query, platform, controller.signal)
      if (!controller.signal.aborted) {
        setSearchResults(results)
      }
    } catch (error) {
      if (error?.name === 'AbortError' || controller.signal.aborted) return
      setSearchError(error.message?.startsWith('Add your free RAWG')
        ? error.message
        : 'Search could not load. Check your connection and try again.')
      setSearchResults([])
    } finally {
      if (!controller.signal.aborted) {
        setSearchLoading(false)
      }
    }
  }, [searchTerm, activePlatform])

  const searchRouteKey = isSearchPage ? `${searchQuery || ''}|${searchCategory || 'All'}` : ''
  const [prevSearchRouteKey, setPrevSearchRouteKey] = useState(searchRouteKey)
  if (searchRouteKey !== prevSearchRouteKey) {
    setPrevSearchRouteKey(searchRouteKey)
    if (isSearchPage && searchQuery) {
      setSearchTerm(searchQuery)
      setActivePlatform(searchCategory || 'All')
      setSearchSubmitted(true)
    } else if (!isSearchPage) {
      setSearchSubmitted(false)
      setSearchTerm('')
      setSearchResults([])
      setSearchError('')
    }
  }

  // Sync search state with URL / prop changes
  useEffect(() => {
    if (!(isSearchPage && searchQuery)) return undefined
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) searchGames(null, searchQuery, searchCategory || 'All')
    })
    return () => {
      cancelled = true
    }
  }, [isSearchPage, searchQuery, searchCategory, searchGames])

  // Listen to search events dispatched from global header
  useEffect(() => {
    function handleShellSearch(event) {
      const query = event.detail?.query?.trim()
      const category = event.detail?.category || 'All'
      if (!query) return
      setSearchTerm(query)
      setActivePlatform(category)
      setSearchSubmitted(true)
      searchGames(null, query, category)
    }
    window.addEventListener('wishradar-shell-search', handleShellSearch)
    return () => window.removeEventListener('wishradar-shell-search', handleShellSearch)
  }, [searchGames])

  // Deal count is already available from props; sectionCounts tracks free/always/coming counts.

  const loadSectionCounts = useCallback(async ({ refresh = false } = {}) => {
    setFreeGamesLoading(!initialFreeCache || refresh)
    setFreeGamesError(false)
    const requests = [
      ['free', 'gamerpower-free-games', 'games'],
      ['always', 'always-free-games', 'games'],
      ['coming', 'epic-free-games', 'upcoming'],
    ]

    const counts = {}
    let gpGames = []
    let epicCurrent = []
    let epicUpcoming = []
    let freeFailures = 0

    await Promise.all(requests.map(async ([key, name, field]) => {
      try {
        const data = await loadSnapshot(name, { refresh })
        counts[key] = Array.isArray(data?.[field]) ? data[field].length : 0
        if (key === 'free') gpGames = Array.isArray(data?.games) ? data.games : []
        if (key === 'coming') {
          epicCurrent = Array.isArray(data?.current) ? data.current : []
          epicUpcoming = Array.isArray(data?.upcoming) ? data.upcoming : []
        }
      } catch {
        counts[key] = 0
        if (key === 'free' || key === 'coming') freeFailures++
      }
    }))

    setSectionCounts((current) => ({ ...current, ...counts }))
    if (gpGames.length > 0 || epicCurrent.length > 0 || epicUpcoming.length > 0) {
      setGamerPowerGames(gpGames)
      setEpicCurrentGames(epicCurrent)
      setUpcomingGames(epicUpcoming)
      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          window.sessionStorage.setItem(
            'wishradar_home_free_v1',
            JSON.stringify({ time: Date.now(), gpGames, epicCurrent, epicUpcoming })
          )
        }
      } catch {
        // ignore storage quota/privacy errors
      }
    }
    setFreeGamesError(freeFailures === 2 && gpGames.length === 0 && epicCurrent.length === 0)
    setFreeGamesLoading(false)
  }, [initialFreeCache])

  useEffect(() => {
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) loadSectionCounts()
    })
    return () => {
      cancelled = true
    }
  }, [loadSectionCounts])

  function handleSelectPlatform(platform) {
    setActivePlatform(platform)
    if (onSearchChange) onSearchChange(searchTerm, platform)
    window.history.pushState(
      {},
      '',
      `/search?q=${encodeURIComponent(searchTerm)}&platform=${encodeURIComponent(platform)}`
    )
    searchGames(null, searchTerm, platform)
  }

  function handleClearSearch() {
    setSearchSubmitted(false)
    setSearchTerm('')
    setSearchResults([])
    setSearchError('')
    if (onSearchChange) onSearchChange('', 'All')
    onNavigate('discover')
  }

  function handleSelectSuggestion(query) {
    setSearchTerm(query)
    if (onSearchChange) onSearchChange(query, activePlatform)
    window.history.pushState(
      {},
      '',
      `/search?q=${encodeURIComponent(query)}&platform=${encodeURIComponent(activePlatform)}`
    )
    searchGames(null, query, activePlatform)
  }

  if (searchSubmitted || isSearchPage) {
    return (
      <SearchResultsView
        searchTerm={searchTerm}
        searchResults={searchResults}
        searchLoading={searchLoading}
        searchError={searchError}
        activePlatform={activePlatform}
        onSelectPlatform={handleSelectPlatform}
        onClearSearch={handleClearSearch}
        onSelectSuggestion={handleSelectSuggestion}
        onRetry={() => searchGames(null, searchTerm, activePlatform)}
        getGameActions={getGameActions}
        onOpenGameDetail={onOpenGameDetail}
      />
    )
  }

  return (
    <HomeRedesign
      deals={deals}
      dealsLoading={dealsLoading}
      dealsError={dealsError}
      freeGames={freeGames}
      featuredFreeGames={featuredFreeGames}
      freeGamesLoading={freeGamesLoading}
      freeGamesError={freeGamesError}
      onRetryFreeGames={() => loadSectionCounts({ refresh: true })}
      upcomingGames={upcomingGames}
      news={news}
      newsLoading={newsLoading}
      newsError={newsError}
      onRetryNews={() => loadNews({ refresh: true })}
      newsUpdatedAt={newsUpdatedAt}
      onNavigate={onNavigate}
      getGameActions={getGameActions}
      searchSubmitted={false}
      searchLoading={false}
      searchError=""
      searchTerm=""
      searchResults={[]}
      session={session}
      wishlist={wishlist}
      onOpenGameDetail={onOpenGameDetail}
    />
  )
}
