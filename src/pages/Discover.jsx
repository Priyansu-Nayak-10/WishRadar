import { Component, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  HeartIcon,
  CheckIcon,
  StarIcon,
  CloseIcon,
  ChevronDownIcon,
} from '../components/icons'
import {
  getNextSlideIndex,
  getPrevSlideTarget,
  normalizeActiveDotIndex,
  isCloneIndex,
} from '../lib/carouselLoop'
import PlatformIcons from '../components/PlatformIcons'
import { fetchRawgGames, searchGamesMulti, hasRawgKey } from '../lib/discoverApi'
import { loadSnapshot } from '../lib/snapshots'
import { rawgImage } from '../lib/rawgImage'
import { useNow } from '../lib/nowStore'
import { cleanNewsText, fetchNewsSnapshot, formatNewsRelativeTime } from '../lib/newsHelpers'
import GameActions from '../components/GameActions'
import TopDeals from '../components/TopDeals'
import PopularGamesSection from '../components/PopularGamesSection'
import ComingSoonSection from '../components/ComingSoonSection'
import SaleBanner from '../components/SaleBanner'
import SafeImage from '../components/SafeImage'
import TimeLeft from '../components/TimeLeft'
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
  isMobile,
  mergeFreeSources,
  normalizeStore,
} from '../lib/freeGames'
import { wishRadarArt } from '../assets/art'

const SKELETON_ITEMS = Array.from({ length: 12 }, (_, i) => i)

function dateString(date) {
  return date.toISOString().slice(0, 10)
}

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

function formatNewsDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
  }).format(date)
}

function formatRelativeTime(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000))
  if (minutes < 60) return `${minutes || 1}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

function formatCountdown(endDate, now) {
  if (!endDate || endDate === 'N/A') return 'Limited Time'
  const str = String(endDate)
  const cleanDate = str.includes('T') ? str : str.replace(' ', 'T') + 'Z'
  const end = new Date(cleanDate).getTime()
  if (Number.isNaN(end)) return 'Limited Time'
  const diff = end - (now || Date.now())
  if (diff <= 0) return 'Ended'
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor((diff % 86400000) / 3600000)
  const mins = Math.floor((diff % 3600000) / 60000)
  if (days > 0) return `${days}d ${hours}h left`
  if (hours > 0) return `${hours}h ${mins}m left`
  return `${mins}m left`
}

const GameTile = memo(function GameTile({ game, badge, getGameActions, onOpenGameDetail }) {
  const platformNames = (game.platforms || [])
    .map((item) => item.platform?.name)
    .filter(Boolean)
    .slice(0, 3)
    .join(', ')

  const actions = getGameActions ? getGameActions({
    title: game.name,
    platform: platformNames || 'Multiple platforms',
    image: game.background_image,
    source: 'catalog',
    sourceId: game.id,
  }) : { owned: false, wishlisted: false, onToggleOwned: () => {}, onToggleWishlist: () => {} }

  const releaseYear = game.released ? game.released.slice(0, 4) : ''

  return (
    <article className="search-game-card">
      <div
        className="search-tile__main-link"
        role="button"
        tabIndex={0}
        onClick={(e) => onOpenGameDetail?.(game, e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onOpenGameDetail?.(game, e.currentTarget)
          }
        }}
        aria-label={`View details for ${game.name}`}
      >
        <div className="search-tile__media">
          <SafeImage
            src={rawgImage(game.background_image, 420)}
            alt={game.name}
            loading="lazy"
            className="search-tile__image"
          />
          {badge && <span className="discovery-image-badge">{badge}</span>}
        </div>
        <div className="search-tile__content">
          <div className="search-tile__meta">
            {releaseYear && <span className="search-tile__year">{releaseYear}</span>}
            {releaseYear && Number(game.rating) > 0 && <span className="search-tile__sep">&middot;</span>}
            {Number(game.rating) > 0 && (
              <span className="search-tile__rating">
                <StarIcon size={14} /> {Number(game.rating).toFixed(1)}
              </span>
            )}
          </div>
          <h3 className="wr-title" title={game.name}>
            {game.name}
          </h3>
          {(game.genres || []).length > 0 && (
            <div className="search-tile__genres">
              {(game.genres || []).slice(0, 2).map((genre) => (
                <span key={genre.id || genre.name} className="wr-store-chip">
                  {genre.name}
                </span>
              ))}
            </div>
          )}
          <div className="search-tile__platforms" aria-label="Platforms">
            <PlatformIcons platforms={game.platforms} size={16} maxIcons={3} />
          </div>
        </div>
      </div>
      <div className="search-tile__actions">
        <button
          type="button"
          className={`wr-icon-btn wr-icon-btn--sm wr-icon-btn--round ${actions.wishlisted ? 'is-on' : ''}`}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            actions.onToggleWishlist()
          }}
          aria-pressed={actions.wishlisted}
          aria-label={actions.wishlisted ? `Remove ${game.name} from wishlist` : `Add ${game.name} to wishlist`}
          title={actions.wishlisted ? 'In wishlist' : 'Add to wishlist'}
        >
          <HeartIcon size={16} />
        </button>
        <button
          type="button"
          className={`wr-icon-btn wr-icon-btn--sm wr-icon-btn--round ${actions.owned ? 'is-on' : ''}`}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            actions.onToggleOwned()
          }}
          aria-pressed={actions.owned}
          aria-label={actions.owned ? `Remove ${game.name} from library` : `Mark ${game.name} as owned`}
          title={actions.owned ? 'In library' : 'Mark as owned'}
        >
          <CheckIcon size={16} strokeWidth={2.4} />
        </button>
      </div>
    </article>
  )
})

const SUGGESTED_SEARCHES = ['Spider-Man', 'Grand Theft Auto V', 'Elden Ring']
const SEARCH_PLATFORMS = ['All', 'PC', 'PlayStation', 'Xbox']

function SearchResultsView({
  searchTerm,
  searchResults,
  searchLoading,
  searchError,
  activePlatform,
  onSelectPlatform,
  onClearSearch,
  onSelectSuggestion,
  onRetry,
  getGameActions,
  hasKey,
  onOpenGameDetail,
}) {
  const [sortBy, setSortBy] = useState('relevant')

  const sortedResults = useMemo(() => {
    if (sortBy === 'relevant') return searchResults
    const copy = [...searchResults]
    if (sortBy === 'rating') {
      copy.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0))
    } else if (sortBy === 'newest') {
      copy.sort((a, b) => {
        const ta = a.released ? Date.parse(a.released) || 0 : 0
        const tb = b.released ? Date.parse(b.released) || 0 : 0
        return tb - ta
      })
    }
    return copy
  }, [searchResults, sortBy])

  return (
    <div className="search-results-page">
      {!hasKey && <SetupHint />}

      <div className="search-results-header">
        <div className="search-results-heading">
          <p className="wr-eyebrow">Search results</p>
          <div className="search-results-title-row">
            <h1 className="wr-heading">
              Results for <em>&ldquo;{searchTerm}&rdquo;</em>
            </h1>
            <button
              type="button"
              className="wr-chip search-clear-button"
              onClick={onClearSearch}
            >
              Clear search <CloseIcon size={16} />
            </button>
          </div>
          {!searchLoading && !searchError && (
            <p className="search-results-meta">
              {searchResults.length} {searchResults.length === 1 ? 'game' : 'games'} found
              {activePlatform !== 'All' ? ` for ${activePlatform}` : ''}
            </p>
          )}
        </div>

        <div className="search-results-controls">
          <div className="search-platform-filters" role="group" aria-label="Platform filters">
            {SEARCH_PLATFORMS.map((platform) => (
              <button
                key={platform}
                type="button"
                aria-pressed={activePlatform === platform}
                className={`wr-chip ${activePlatform === platform ? 'is-active' : ''}`}
                onClick={() => onSelectPlatform(platform)}
              >
                {platform}
              </button>
            ))}
          </div>
          <label className="search-sort-wrap">
            <select
              className="wr-chip search-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort search results"
            >
              <option value="relevant">Most relevant</option>
              <option value="rating">Top rated</option>
              <option value="newest">Newest</option>
            </select>
            <ChevronDownIcon size={16} className="search-sort-chevron" aria-hidden="true" />
          </label>
        </div>
      </div>

      {searchLoading && (
        <div className="search-grid-loading" aria-label="Loading search results">
          {SKELETON_ITEMS.map((i) => (
            <div key={i} className="search-tile-skeleton lr-skeleton" />
          ))}
        </div>
      )}

      {searchError && (
        <div className="search-error-state" role="alert">
          <p>{searchError}</p>
          <button type="button" className="lr-button" onClick={onRetry}>
            Retry search
          </button>
        </div>
      )}

      {!searchLoading && !searchError && searchResults.length === 0 && (
        <div className="search-empty-state">
          <div className="lr-art-fallback" aria-hidden="true">?</div>
          <h2>No games matched.</h2>
          <p>Try the full title or check the spelling.</p>
          <div className="search-popular-searches">
            <span>Popular searches:</span>
            {SUGGESTED_SEARCHES.map((query) => (
              <button
                key={query}
                type="button"
                className="search-suggestion-link"
                onClick={() => onSelectSuggestion(query)}
              >
                {query}
              </button>
            ))}
          </div>
        </div>
      )}

      {!searchLoading && !searchError && searchResults.length > 0 && (
        <div className="search-results-grid">
          {sortedResults.map((game) => (
            <GameTile
              key={game.id}
              game={game}
              getGameActions={getGameActions}
              onOpenGameDetail={onOpenGameDetail}
            />
          ))}
        </div>
      )}
    </div>
  )
}

const NewsTile = memo(function NewsTile({ article }) {
  const [imageFailed, setImageFailed] = useState(false)

  return (
    <article className={`news-card ${article.image ? '' : 'is-no-image'}`}>
      {article.image && !imageFailed ? (
        <img
          src={article.image}
          alt={article.title}
          loading="lazy"
          className="news-image"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <div className="news-image-fallback" role="img" aria-label="No image available">RADAR</div>
      )}
      <div className="news-copy">
        <div className="news-meta">
          <span>{article.source || 'Gaming news'}</span>
          <span>{formatNewsDate(article.publishedAt)}</span>
        </div>
        <h3>{article.title}</h3>
        {article.summary && <p>{article.summary}</p>}
        <a href={article.link} target="_blank" rel="noopener noreferrer" className="news-link">
          Read story <span aria-hidden="true">-&gt;</span>
        </a>
      </div>
    </article>
  )
})

function SetupHint() {
  return (
    <div className="api-setup-hint">
      <strong>Turn on game discovery</strong>
      <p>
        RAWG provides search, popularity, release dates, and game genres. Create a free personal API key,
        then add it to your local environment file.
      </p>
      <ol>
        <li>
          Get a key at <a href="https://rawg.io/apidocs" target="_blank" rel="noopener noreferrer">rawg.io/apidocs</a>.
        </li>
        <li>Create <code>.env.local</code> in the project folder.</li>
        <li>Add <code>VITE_RAWG_API_KEY=your_key_here</code> and restart <code>npm run dev</code>.</li>
      </ol>
      <small>Free plan: up to 20,000 requests per month for personal projects; link back to RAWG where its data is shown.</small>
    </div>
  )
}

function decodeText(value) {
  if (!value || typeof document === 'undefined') return value || ''
  const textArea = document.createElement('textarea')
  textArea.innerHTML = value
  return textArea.value
}

class HeroErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, errorInfo) {
    if (import.meta.env?.DEV) {
      console.error('HeroErrorBoundary caught an error:', error, errorInfo)
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="home-hero-wrap">
          <div className="lr-art-fallback">WISHRADAR</div>
          <div className="home-hero-overlay" />
          <div className="home-hero-copy">
            <span className="lr-badge lr-badge--lime">WISHRADAR</span>
            <h1>Featured Gaming Radar</h1>
            <p>Track PC deals, free giveaways, and upcoming game alerts.</p>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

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
  newsUpdatedAt,
  onNavigate,
  getGameActions,
  searchSubmitted,
  searchLoading,
  searchError,
  searchTerm,
  searchResults,
  hasKey,
  session,
  wishlist = [],
  onOpenGameDetail,
}) {
  const [heroIndex, setHeroIndex] = useState(0)
  const heroCarouselRef = useRef(null)
  const heroIndexRef = useRef(0)
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [isTouching, setIsTouching] = useState(false)
  const [isTabHidden, setIsTabHidden] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const now = useNow()

  const newsPanelRef = useRef(null)
  const [newsPanelHeight, setNewsPanelHeight] = useState(null)

  // Listen to prefers-reduced-motion and tab visibility changes
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(mediaQuery.matches)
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
          actionUrl: deal.url || '#',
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
        .filter((game) => game && typeof game === 'object' && game.title && game.image && game.image.trim())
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
          actionUrl: chosenUpcoming.slug ? `https://store.epicgames.com/p/${chosenUpcoming.slug}` : 'https://store.epicgames.com',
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
  }, [deals, freeGames, upcomingGames, now])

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
      {!hasKey && <SetupHint />}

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
          ) : dealsLoading && !heroSlides.length ? (
            <div className="lr-skeleton home-hero-skeleton" />
          ) : heroSlides.length > 0 ? (
            <>
              <div
                className="home-hero-carousel"
                id="home-hero-carousel"
                ref={heroCarouselRef}
              >
                {displaySlides.map((slide, index) => {
                  const isClone = Boolean(slide.isClone)
                  const activeDotIndex = normalizeActiveDotIndex(heroIndex, heroSlides.length)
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
                            : 'Upcoming'}
                        </span>
                        <h1>{slide.title}</h1>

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
                                className={`wr-cta home-hero-cta ${upcomingActions.wishlisted ? 'is-on' : ''}`}
                                tabIndex={isActive && !isClone ? 0 : -1}
                                onClick={() => upcomingActions.onToggleWishlist()}
                              >
                                {upcomingActions.wishlisted ? 'In Wishlist' : 'Add to wishlist'}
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

              <div className="home-hero-controls" role="tablist" aria-label="Featured slides">
                {heroSlides.map((slide, index) => {
                  const isActive = normalizeActiveDotIndex(heroIndex, heroSlides.length) === index
                  return (
                    <button
                      type="button"
                      key={slide.id}
                      role="tab"
                      aria-selected={isActive}
                      aria-current={isActive ? 'true' : undefined}
                      aria-label={`Go to slide ${index + 1}: ${slide.title}`}
                      className={`home-hero-dot ${isActive ? 'is-active' : ''}`}
                      onClick={() => goToHero(index)}
                    >
                      <span className="home-hero-dot__inner" aria-hidden="true" />
                    </button>
                  )
                })}
              </div>

              <div className="sr-only" aria-live={isPaused ? 'polite' : 'off'}>
                Slide {normalizeActiveDotIndex(heroIndex, heroSlides.length) + 1} of {heroSlides.length}: {heroSlides[normalizeActiveDotIndex(heroIndex, heroSlides.length)]?.title}
              </div>
            </>
          ) : (
            <div className="lr-skeleton home-hero-skeleton" />
          )}
        </div>
        </HeroErrorBoundary>

        <aside className="home-feature-side home-feature-side--free">
          <section className="home-side-card">
            <div className="home-side-card__header">
              <div>
                <p className="wr-eyebrow">Limited time</p>
                <h2 className="wr-heading" style={{ fontSize: '22px' }}>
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
            {featuredFreeGames.length > 0 ? (
              <div className="home-feature-free-list">
                {featuredFreeGames.map((game, idx) => {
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
            ) : freeGamesLoading ? (
              <div className="lr-skeleton" />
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

      <TopDeals getGameActions={getGameActions} onNavigate={onNavigate} />

      <SaleBanner onOpenSales={() => onNavigate('sales')} />

      <PopularGamesSection
        deals={deals}
        getGameActions={getGameActions}
        onNavigate={onNavigate}
        onOpenGameDetail={onOpenGameDetail}
      />

      <ComingSoonSection
        deals={deals}
        getGameActions={getGameActions}
        onNavigate={onNavigate}
      />

      <section className="discover-section home-news-grid" ref={newsPanelRef}>
        <div className="lr-section-heading">
          <div className="lr-section-heading__copy">
            <span className="lr-section-heading__kicker">LATEST FROM THE INDUSTRY</span>
            <h2>Latest <strong>News</strong></h2>
          </div>
          <button type="button" className="lr-button lr-button--ghost" onClick={() => onNavigate('news')}>View All</button>
        </div>
        {newsLoading ? (
          <div className="lr-skeleton" />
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

      <section className="home-promo-banner" style={matchedNewsPanelStyle} onClick={() => onNavigate('account')}>
          {wishRadarArt.promo.src ? <img src={wishRadarArt.promo.src} alt={wishRadarArt.promo.alt} loading="lazy" /> : <span className="home-promo-radar" aria-hidden="true" />}
          <span><small>WISHRADAR ALERTS</small><strong>Connect Telegram, never miss a free game</strong><em>Connect Telegram</em></span>
      </section>
    </div>
  )
}

export default function Discover({
  library,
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

  const [news, setNews] = useState([])
  const [newsUpdatedAt, setNewsUpdatedAt] = useState('')
  const [newsError, setNewsError] = useState('')
  const [newsLoading, setNewsLoading] = useState(true)

  // Search state
  const [searchTerm, setSearchTerm] = useState(searchQuery || '')
  const [activePlatform, setActivePlatform] = useState(searchCategory || 'All')
  const [searchResults, setSearchResults] = useState([])
  const [searchError, setSearchError] = useState('')
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchSubmitted, setSearchSubmitted] = useState(Boolean(isSearchPage && searchQuery))

  const [sectionCounts, setSectionCounts] = useState({
    free: 0,
    deals: 0,
    always: 0,
    coming: 0,
  })
  const [gamerPowerGames, setGamerPowerGames] = useState([])
  const [epicCurrentGames, setEpicCurrentGames] = useState([])
  const [upcomingGames, setUpcomingGames] = useState([])
  const [freeGamesLoading, setFreeGamesLoading] = useState(true)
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

  async function loadNews() {
    setNewsLoading(true)
    setNewsError('')
    try {
      const data = await fetchNewsSnapshot()
      setNewsUpdatedAt(data.generatedAt || '')
      const stories = Array.isArray(data.articles) ? data.articles : []
      setNews(
        stories
          .filter((article) => !article.sponsored && article.title && article.link)
          .slice(0, 3)
      )
    } catch {
      setNewsError('Gaming news could not load right now. Please try again later.')
    } finally {
      setNewsLoading(false)
    }
  }

  useEffect(() => {
    loadNews()
  }, [])

  const searchGames = useCallback(async (event, queryParam, platformParam) => {
    if (event?.preventDefault) event.preventDefault()
    const query = (queryParam !== undefined ? queryParam : searchTerm).trim()
    const platform = platformParam !== undefined ? platformParam : activePlatform
    if (!query) return

    setSearchSubmitted(true)
    setSearchLoading(true)
    setSearchError('')
    try {
      const results = await searchGamesMulti(query, platform)
      setSearchResults(results)
    } catch (error) {
      setSearchError(error.message?.startsWith('Add your free RAWG')
        ? error.message
        : 'Search could not load. Check your connection and try again.')
      setSearchResults([])
    } finally {
      setSearchLoading(false)
    }
  }, [searchTerm, activePlatform])

  // Sync search state with URL / prop changes
  useEffect(() => {
    if (isSearchPage && searchQuery) {
      setSearchTerm(searchQuery)
      setActivePlatform(searchCategory || 'All')
      setSearchSubmitted(true)
      searchGames(null, searchQuery, searchCategory || 'All')
    } else if (!isSearchPage) {
      setSearchSubmitted(false)
      setSearchTerm('')
      setSearchResults([])
      setSearchError('')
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

  useEffect(() => {
    setSectionCounts((current) => ({ ...current, deals: deals.length }))
  }, [deals.length])

  const loadSectionCounts = useCallback(async ({ refresh = false } = {}) => {
    setFreeGamesLoading(true)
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
    setGamerPowerGames(gpGames)
    setEpicCurrentGames(epicCurrent)
    setUpcomingGames(epicUpcoming)
    setFreeGamesError(freeFailures === 2 && gpGames.length === 0 && epicCurrent.length === 0)
    setFreeGamesLoading(false)
  }, [])

  useEffect(() => {
    loadSectionCounts()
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
        hasKey={hasRawgKey}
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
      newsUpdatedAt={newsUpdatedAt}
      onNavigate={onNavigate}
      getGameActions={getGameActions}
      searchSubmitted={false}
      searchLoading={false}
      searchError=""
      searchTerm=""
      searchResults={[]}
      hasKey={hasRawgKey}
      session={session}
      wishlist={wishlist}
      onOpenGameDetail={onOpenGameDetail}
    />
  )
}
