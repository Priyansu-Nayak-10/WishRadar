import { memo, useEffect, useMemo, useRef, useState } from 'react'
import FullBleedCard from './cards/FullBleedCard.jsx'
import { buildCardImageCandidates } from '../lib/cardImages.js'
import { rawgImage } from '../lib/rawgImage.js'
import PlatformIcons from './PlatformIcons.jsx'
import { fetchRawgGames, hasRawgKey } from '../lib/discoverApi.js'
import { titleKey } from '../lib/wishlistAlerts.js'
import { formatDealPrice, matchDealForGame } from '../lib/dealsData.js'
import {
  HeartIcon,
  StarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from './icons'

// Platform ID filters for RAWG
const PLATFORM_CHIPS = [
  { label: 'All', value: 'All', id: '' },
  { label: 'PC', value: 'PC', id: '4' },
  { label: 'PlayStation', value: 'PlayStation', id: '187,18' },
  { label: 'Xbox', value: 'Xbox', id: '186,1' },
]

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

// ─── Platform Icons Component ────────────────────────────────────────────────
function GamePlatformIcons({ game }) {
  const combined = useMemo(
    () => [...(game.parent_platforms || []), ...(game.platforms || [])],
    [game.parent_platforms, game.platforms]
  )

  return (
    <div className="popular-game-card__platform-icons" aria-label="Available platforms">
      <PlatformIcons platforms={combined} size={16} />
    </div>
  )
}

const POPULAR_SKELETON_BOTTOM = (
  <>
    <div className="popular-game-card__skel-title lr-skeleton" />
    <div className="popular-game-card__skel-meta lr-skeleton" />
    <div className="popular-game-card__skel-platforms lr-skeleton" />
    <div className="popular-game-card__skel-price lr-skeleton" />
  </>
)

// ─── Popular Game Card ────────────────────────────────────────────────────────
const PopularGameCard = memo(function PopularGameCard({
  game,
  rank,
  deals,
  getGameActions,
  onOpenGameDetail,
  loading = false,
}) {
  const dealMatch = useMemo(() => {
    if (!game) return null
    return matchDealForGame(game, deals)
  }, [deals, game])

  const candidates = useMemo(() => {
    if (!game) return []
    return buildCardImageCandidates({
      steamAppId: dealMatch?.steamAppId,
      image: rawgImage(game.background_image, 600) || game.background_image,
    })
  }, [dealMatch?.steamAppId, game])

  if (loading) {
    return (
      <FullBleedCard
        loading
        className="popular-game-card"
        skeletonBottom={POPULAR_SKELETON_BOTTOM}
      />
    )
  }

  if (!game) return null

  const actions = getGameActions({
    title: game.name,
    platform: 'Multiplatform',
    image: game.background_image,
    source: 'rawg-popular',
    sourceId: game.id,
  })

  const genreName = game.genres?.[0]?.name || 'Action'
  const ratingVal = game.rating ? game.rating.toFixed(1) : null
  const cut = Number(dealMatch?.cut || 0)
  const salePrice = Number(dealMatch?.price || 0)
  const regularPrice = Number(dealMatch?.regular || 0)

  return (
    <FullBleedCard
      title={game.name}
      imageCandidates={candidates}
      imageResetKey={`${game.id || game.name}|${dealMatch?.steamAppId || ''}`}
      className="popular-game-card"
      testId="popular-game-card"
      topLeft={<span className="wr-badge wr-badge--rank">#{rank}</span>}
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
          aria-label={actions.owned ? `${game.name} is in your library` : actions.wishlisted ? `Remove ${game.name} from wishlist` : `Add ${game.name} to wishlist`}
          title={actions.owned ? 'In Library (Owned)' : actions.wishlisted ? 'Saved to Wishlist' : 'Add to Wishlist'}
        >
          <HeartIcon size={15} />
        </button>
      }
    >
      {/* Title: max 2 lines, grows upward */}
      <h3 className="wr-title popular-game-card__title" title={game.name}>
        <button
          type="button"
          className="popular-game-card__link popular-game-card__link-btn"
          onClick={(e) => {
            e.stopPropagation()
            onOpenGameDetail?.(game, e.currentTarget)
          }}
        >
          {game.name}
        </button>
      </h3>

      {/* Rating + genre line */}
      <div className="popular-game-card__meta">
        {ratingVal && (
          <span className="popular-game-card__rating">
            <StarIcon size={14} /> {ratingVal}
          </span>
        )}
        {ratingVal && <span className="popular-game-card__dot">·</span>}
        <span className="popular-game-card__genre">{genreName}</span>
      </div>

      {/* Platform icons */}
      <div className="popular-game-card__footer">
        <GamePlatformIcons game={game} />
      </div>

      {/* Bottom row: Deal pill + price OR Check price */}
      <div className="popular-game-card__deal-row">
        {dealMatch && cut > 0 ? (
          <button
            type="button"
            className="popular-game-card__deal-trigger"
            onClick={(e) => {
              e.stopPropagation()
              onOpenGameDetail?.(game, e.currentTarget)
            }}
            aria-label={`View deal for ${game.name}: ${formatDealPrice(salePrice)}`}
          >
            <span className="wr-badge wr-badge--discount popular-game-card__cut-pill">
              -{Math.round(cut)}%
            </span>
            <strong className="wr-price-sale popular-game-card__sale-price">
              {formatDealPrice(salePrice)}
            </strong>
            {regularPrice > salePrice && (
              <del className="wr-price-old popular-game-card__old-price">
                {formatDealPrice(regularPrice)}
              </del>
            )}
          </button>
        ) : (
          <button
            type="button"
            className="wr-cta popular-game-card__check-btn"
            onClick={(e) => {
              e.stopPropagation()
              onOpenGameDetail?.(game, e.currentTarget)
            }}
          >
            Check price
          </button>
        )}
      </div>
    </FullBleedCard>
  )
})

// ─── Main Section Component ──────────────────────────────────────────────────
export default function PopularGamesSection({
  deals = [],
  getGameActions = () => ({ owned: false, wishlisted: false, onToggleWishlist: () => {}, onToggleOwned: () => {} }),
  onNavigate = () => {},
  onOpenGameDetail,
}) {
  const [platform, setPlatform] = useState('All')
  const [gamesByPlatform, setGamesByPlatform] = useState({})
  const [liveDeals, setLiveDeals] = useState({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [isVisible, setIsVisible] = useState(false)

  const sectionRef = useRef(null)
  const scrollRowRef = useRef(null)

  // Lazy loading via IntersectionObserver
  useEffect(() => {
    if (!sectionRef.current || isVisible) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '300px' }
    )
    observer.observe(sectionRef.current)
    return () => observer.disconnect()
  }, [isVisible])

  // Fetch games when visible and platform changes
  useEffect(() => {
    if (!isVisible || !hasRawgKey) return

    // If already loaded in state, don't refetch
    if (gamesByPlatform[platform]?.length > 0) return

    let cancelled = false
    const activeChip = PLATFORM_CHIPS.find((c) => c.value === platform) || PLATFORM_CHIPS[0]

    const loadGames = async () => {
      setLoading(true)
      setError('')
      try {
        const params = {
          ordering: '-added',
          page_size: '12',
          exclude_additions: 'true',
        }
        if (activeChip.id) {
          params.platforms = activeChip.id
        }

        const cacheLabel = `popular_v2_${platform.toLowerCase()}`
        const res = await fetchRawgGames(params, cacheLabel)
        const rawList = Array.isArray(res?.results) ? res.results : []

        // Drop items without images & dedupe by normalized title
        const seen = new Set()
        const cleaned = []
        for (const item of rawList) {
          if (!item || !item.name || !item.background_image) continue
          const k = titleKey(item.name)
          if (seen.has(k)) continue
          seen.add(k)
          cleaned.push(item)
          if (cleaned.length >= 12) break
        }

        if (!cancelled) {
          setGamesByPlatform((prev) => ({
            ...prev,
            [platform]: cleaned,
          }))
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Could not load popular games.')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadGames()

    return () => {
      cancelled = true
    }
  }, [isVisible, platform, gamesByPlatform])

  // Horizontal scroll navigation
  const scroll = (direction) => {
    if (!scrollRowRef.current) return
    const container = scrollRowRef.current
    const scrollAmount = container.clientWidth * 0.75
    container.scrollBy({
      left: direction === 'next' ? scrollAmount : -scrollAmount,
      behavior: 'smooth',
    })
  }

  const currentList = gamesByPlatform[platform] || []

  // Check which popular games are missing deal information from snapshot,
  // and fetch fallback prices from /api/itad-prices with session caching
  useEffect(() => {
    if (!currentList || currentList.length === 0) return

    const missingTitles = []
    for (const g of currentList) {
      const match = matchDealForGame(g, deals)
      if (!match) {
        const key = titleKey(g.name)
        if (!liveDeals[key]) {
          // Check sessionStorage cache first
          try {
            const cached = sessionStorage.getItem(`wr_pop_deal_${key}`)
            if (cached) {
              const parsed = JSON.parse(cached)
              if (parsed && Date.now() - parsed.timestamp < 30 * 60 * 1000) {
                setLiveDeals((prev) => ({ ...prev, [key]: parsed.deal }))
                continue
              }
            }
          } catch {
            // ignore session storage error
          }
          missingTitles.push(g.name)
        }
      }
    }

    if (missingTitles.length === 0) return

    let cancelled = false
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3500)

    fetch('/api/itad-prices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titles: missingTitles.slice(0, 10) }),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        clearTimeout(timer)
        if (cancelled || !data?.prices) return
        const updates = {}
        for (const [title, info] of Object.entries(data.prices)) {
          if (info && info.bestDeal) {
            const tk = titleKey(title)
            const dealObj = {
              price: info.bestDeal.price,
              regular: info.bestDeal.regular,
              cut: info.bestDeal.cut,
              shop: { name: info.bestDeal.store },
              url: info.bestDeal.url,
            }
            updates[tk] = dealObj
            try {
              sessionStorage.setItem(
                `wr_pop_deal_${tk}`,
                JSON.stringify({ timestamp: Date.now(), deal: dealObj })
              )
            } catch {
              // ignore
            }
          }
        }
        if (Object.keys(updates).length > 0) {
          setLiveDeals((prev) => ({ ...prev, ...updates }))
        }
      })
      .catch(() => {
        clearTimeout(timer)
      })

    return () => {
      cancelled = true
      clearTimeout(timer)
      controller.abort()
    }
  }, [currentList, deals, liveDeals])

  // Combined deals list including live fallbacks for PopularGameCard
  const mergedDeals = useMemo(() => {
    const liveItems = Object.entries(liveDeals).map(([key, d]) => ({
      ...d,
      title: key,
    }))
    return [...deals, ...liveItems]
  }, [deals, liveDeals])

  const handleRetry = () => {
    setGamesByPlatform((prev) => ({ ...prev, [platform]: undefined }))
  }

  return (
    <section
      className="popular-games-section"
      ref={sectionRef}
      aria-labelledby="popular-games-heading"
    >
      <header className="popular-games-section__header">
        <div className="popular-games-section__header-left">
          <span className="popular-games-section__kicker">Trending</span>
          <h2 id="popular-games-heading" className="popular-games-section__title">
            Popular <em>Games</em>
          </h2>
          <p className="popular-games-section__sub">Most added to collections</p>
        </div>

        <div className="popular-games-section__controls">
          {/* Platform Filter Chips */}
          <div className="popular-games-section__chips" role="group" aria-label="Filter by platform">
            {PLATFORM_CHIPS.map((chip) => (
              <button
                key={chip.value}
                type="button"
                className={`wr-chip ${platform === chip.value ? 'is-active' : ''}`}
                onClick={() => setPlatform(chip.value)}
                aria-pressed={platform === chip.value}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Desktop Arrow Buttons */}
          <div className="popular-games-section__arrows">
            <button
              type="button"
              className="wr-icon-btn wr-icon-btn--round"
              onClick={() => scroll('prev')}
              aria-label="Scroll left"
            >
              <ChevronLeftIcon />
            </button>
            <button
              type="button"
              className="wr-icon-btn wr-icon-btn--round"
              onClick={() => scroll('next')}
              aria-label="Scroll right"
            >
              <ChevronRightIcon />
            </button>
          </div>

          {/* View All */}
          <button
            type="button"
            className="popular-games-section__view-all"
            onClick={() => onNavigate('search')}
          >
            View all
          </button>
        </div>
      </header>

      {/* Setup Hint if RAWG API key is not configured */}
      {!hasRawgKey && <SetupHint />}

      {/* Skeletons while loading */}
      {hasRawgKey && loading && currentList.length === 0 && (
        <div className="popular-games-section__row" aria-busy="true">
          {Array.from({ length: 12 }).map((_, i) => (
            <PopularGameCard key={`pop-skel-${i}`} loading />
          ))}
        </div>
      )}

      {/* Error State */}
      {hasRawgKey && error && currentList.length === 0 && (
        <div className="popular-games-section__message">
          <p>{error}</p>
          <button
            type="button"
            className="lr-button lr-button--secondary"
            onClick={handleRetry}
          >
            Retry
          </button>
        </div>
      )}

      {/* Scrollable Game Cards */}
      {hasRawgKey && currentList.length > 0 && (
        <div className="popular-games-section__row" ref={scrollRowRef}>
          {currentList.map((game, idx) => (
            <PopularGameCard
              key={game.id}
              game={game}
              rank={idx + 1}
              deals={mergedDeals}
              getGameActions={getGameActions}
              onOpenGameDetail={onOpenGameDetail}
            />
          ))}
        </div>
      )}
    </section>
  )
}
