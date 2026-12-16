import { memo, useEffect, useMemo, useRef, useState } from 'react'
import FullBleedCard from './cards/FullBleedCard.jsx'
import { buildCardImageCandidates } from '../lib/cardImages.js'
import { rawgImage } from '../lib/rawgImage.js'
import { useNow } from '../lib/nowStore.js'
import TimeLeft from './TimeLeft.jsx'
import PlatformIcons from './PlatformIcons.jsx'
import { fetchRawgGames } from '../lib/discoverApi.js'
import { loadSnapshot } from '../lib/snapshots.js'
import { cleanTitle, dedupeKey, filterUpcomingGiveaways, formatStartsIn } from '../lib/freeGames.js'
import { formatDealPrice, matchDealForGame } from '../lib/dealsData.js'
import { mapComingSoonToModalInput } from '../lib/modalInputs.js'
import {
  HeartIcon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from './icons'

export function formatReleaseChip(
  item = {},
  currentYear = new Date().getFullYear(),
  now = Date.now()
) {
  if (item.type === 'giveaway') {
    const startMs = item.startDate ? Date.parse(item.startDate) : NaN
    if (Number.isFinite(startMs) && startMs > now) {
      const d = new Date(startMs)
      const sameYear = d.getFullYear() === currentYear
      const shortDate = new Intl.DateTimeFormat('en-IN', {
        month: 'short',
        day: 'numeric',
        year: sameYear ? undefined : 'numeric',
      }).format(d)
      const fullDate = new Intl.DateTimeFormat('en-IN', {
        month: 'long',
        day: 'numeric',
        year: sameYear ? undefined : 'numeric',
      }).format(d)
      return {
        kind: 'free',
        label: `Starts ${shortDate}`,
        title: `Free giveaway starts ${fullDate}`,
        ariaLabel: `Free giveaway starts ${fullDate}`,
        showCalendar: false,
      }
    }
    return {
      kind: 'free',
      label: 'Free soon',
      title: 'Free giveaway starting soon',
      ariaLabel: 'Free giveaway starting soon',
      showCalendar: false,
    }
  }
  if (item.tba || !item.released) {
    return {
      kind: 'tba',
      label: 'TBA',
      title: 'Release date TBA',
      ariaLabel: 'Release date TBA',
      showCalendar: false,
    }
  }
  const d = new Date(`${item.released}T00:00:00`)
  if (Number.isNaN(d.getTime())) {
    return {
      kind: 'tba',
      label: 'TBA',
      title: 'Release date TBA',
      ariaLabel: 'Release date TBA',
      showCalendar: false,
    }
  }
  const sameYear = d.getFullYear() === currentYear
  const shortDate = new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  }).format(d)
  const fullDate = new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  }).format(d)
  return {
    kind: 'release',
    label: shortDate,
    title: `Releases ${fullDate}`,
    ariaLabel: `Releases ${fullDate}`,
    showCalendar: true,
  }
}

// ─── Platform Icons Component ────────────────────────────────────────────────
function ComingSoonPlatformIcons({ item }) {
  const isGiveaway = item.type === 'giveaway'
  const platforms = useMemo(
    () => (isGiveaway ? ['pc'] : [...(item.parent_platforms || []), ...(item.platforms || [])]),
    [isGiveaway, item.parent_platforms, item.platforms]
  )

  return (
    <div className="coming-game-card__platform-icons" aria-label="Available platforms">
      <PlatformIcons platforms={platforms} size={16} />
    </div>
  )
}

const COMING_SKELETON_BOTTOM = (
  <>
    <div className="coming-game-card__skel-title lr-skeleton" />
    <div className="coming-game-card__skel-meta lr-skeleton" />
    <div className="coming-game-card__skel-platforms lr-skeleton" />
  </>
)

// ─── Coming Soon Card ────────────────────────────────────────────────────────
const ComingSoonCardItem = memo(function ComingSoonCardItem({
  item,
  deals = [],
  now,
  getGameActions,
  onOpenGameDetail,
  loading = false,
}) {
  const isGiveaway = item?.type === 'giveaway'
  const title = item ? cleanTitle(item.title || item.name) : ''

  const dealMatch = useMemo(() => {
    if (!item || isGiveaway) return null
    return matchDealForGame({ title }, deals)
  }, [item, isGiveaway, title, deals])

  const candidates = useMemo(() => {
    if (!item) return []
    const rawImg = item.image || item.background_image
    return buildCardImageCandidates({
      steamAppId: dealMatch?.steamAppId,
      image: rawgImage(rawImg, 600) || rawImg,
    })
  }, [item, dealMatch?.steamAppId])

  // Giveaway Countdown (no duplicate release date line)
  const countdownText = useMemo(() => {
    if (!item || !isGiveaway || !item.startDate) return null
    const text = formatStartsIn(item.startDate, now)
    return text.replace(/^Starts\s+/i, '')
  }, [item, isGiveaway, now])

  if (loading) {
    return (
      <FullBleedCard
        loading
        className="coming-game-card"
        skeletonBottom={COMING_SKELETON_BOTTOM}
      />
    )
  }

  if (!item) return null

  if (isGiveaway && item.startDate) {
    const startMs = Date.parse(item.startDate)
    if (Number.isFinite(startMs) && startMs <= now) return null
  }

  const actions = getGameActions({
    title,
    platform: isGiveaway ? 'Epic Games' : 'Multiplatform',
    image: item.image || item.background_image,
    source: isGiveaway ? 'epic-upcoming' : 'rawg-upcoming',
    sourceId: item.id,
  })

  const releaseChip = formatReleaseChip(item, new Date(now).getFullYear(), now)

  const openUrl = isGiveaway
    ? item.slug && !/^[0-9a-f-]{30,}$/i.test(item.slug)
      ? `https://store.epicgames.com/p/${item.slug}`
      : `https://store.epicgames.com/browse?q=${encodeURIComponent(title)}`
    : item.slug
      ? `https://rawg.io/games/${item.slug}`
      : `https://rawg.io/games/${item.id}`

  return (
    <FullBleedCard
      title={title}
      imageCandidates={candidates}
      imageResetKey={`${item.id || item.slug || title}|${dealMatch?.steamAppId || ''}`}
      className="coming-game-card"
      testId="coming-soon-card"
      topRightCount={1}
      topLeft={
        <span
          className={`wr-badge ${releaseChip.kind === 'free' ? 'wr-badge--free' : 'wr-badge--release'}`}
          title={releaseChip.title}
          aria-label={releaseChip.ariaLabel || releaseChip.title}
        >
          {releaseChip.showCalendar && <CalendarIcon size={12} aria-hidden="true" />}
          <span>{releaseChip.label}</span>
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
          aria-label={actions.owned ? `${title} is in your library` : actions.wishlisted ? `Remove ${title} from wishlist` : `Add ${title} to wishlist`}
          title={actions.owned ? 'In Library (Owned)' : actions.wishlisted ? 'Saved to Wishlist' : 'Add to Wishlist'}
        >
          <HeartIcon size={15} />
        </button>
      }
    >
      <h3 className="wr-title coming-game-card__title" title={title}>
        <button
          type="button"
          className="wr-card-open-btn coming-game-card__link"
          onClick={(e) =>
            onOpenGameDetail?.(
              mapComingSoonToModalInput(item, {
                isGiveaway,
                releaseLabel: releaseChip?.title || releaseChip?.label || null,
                dealMatch,
              }),
              e.currentTarget
            )
          }
          aria-label={`View details for ${title}`}
        >
          {title}
        </button>
      </h3>

      {(countdownText || (dealMatch && Number(dealMatch.cut) > 0)) && (
        <div className="coming-game-card__meta-row">
          {dealMatch && Number(dealMatch.cut) > 0 && (
            <span className="wr-badge wr-badge--discount coming-game-card__price-badge">
              -{Math.round(Number(dealMatch.cut))}% {formatDealPrice(dealMatch.price)}
            </span>
          )}
          {countdownText && (
            <TimeLeft
              variant="chip"
              tone="calm"
              endDate={item.startDate}
              label={countdownText}
              now={now}
            />
          )}
        </div>
      )}

      <div className="coming-game-card__footer">
        <ComingSoonPlatformIcons item={item} />
      </div>
    </FullBleedCard>
  )
})

// ─── Main Section Component ──────────────────────────────────────────────────
export default function ComingSoonSection({
  deals = [],
  freeGames = [],
  getGameActions = () => ({ owned: false, wishlisted: false, onToggleWishlist: () => {}, onToggleOwned: () => {} }),
  onNavigate = () => {},
  onOpenGameDetail,
}) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [isVisible, setIsVisible] = useState(true)
  const now = useNow()

  const sectionRef = useRef(null)
  const scrollRowRef = useRef(null)

  // Lazy loading observer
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

  // Load Epic giveaways & RAWG upcoming releases
  useEffect(() => {
    if (!isVisible) return

    let cancelled = false

    const loadData = async () => {
      setLoading(true)
      let epicUpcoming = []
      let rawgUpcoming = []

      // 1 & 2. Fetch Epic snapshot and RAWG upcoming releases (+90 days) in parallel
      const today = new Date()
      const in90Days = new Date(today.getTime() + 90 * 86400000)
      const dateStr = `${today.toISOString().slice(0, 10)},${in90Days.toISOString().slice(0, 10)}`

      const rawgPromise = fetchRawgGames(
        {
          dates: dateStr,
          ordering: '-added',
          platforms: '4,187,186,1,18',
          page_size: '12',
          exclude_additions: 'true',
        },
        'upcoming_releases_v2',
        12 * 3600 * 1000
      )

      const [epicRes, rawgRes] = await Promise.allSettled([
        loadSnapshot('epic-free-games'),
        rawgPromise,
      ])

      if (epicRes.status === 'fulfilled' && Array.isArray(epicRes.value?.upcoming)) {
        epicUpcoming = epicRes.value.upcoming.map((item) => {
          const ts = item.startDate ? new Date(item.startDate).getTime() : Infinity
          return {
            ...item,
            type: 'giveaway',
            sortTime: Number.isFinite(ts) ? ts : Infinity,
          }
        })
      }

      if (rawgRes.status === 'fulfilled' && Array.isArray(rawgRes.value?.results)) {
        rawgUpcoming = rawgRes.value.results.map((item) => {
          const ts = item.released && !item.tba ? new Date(`${item.released}T00:00:00`).getTime() : Infinity
          return {
            ...item,
            type: 'release',
            title: item.name,
            image: item.background_image,
            sortTime: Number.isFinite(ts) ? ts : Infinity,
          }
        })
      }

      // 3. Merge, dedupe by titleKey, drop items without image, sort ascending by date
      const combined = [...epicUpcoming, ...rawgUpcoming]
      const seen = new Set()
      const merged = []

      for (const item of combined) {
        const title = item.title || item.name
        const img = item.image || item.background_image
        if (!title || !img) continue
        const k = dedupeKey(title)
        if (seen.has(k)) continue
        seen.add(k)
        merged.push(item)
      }

      // Sort by date ascending
      merged.sort((a, b) => a.sortTime - b.sortTime)

      if (!cancelled) {
        setItems(merged)
        setLoading(false)
      }
    }

    loadData()

    return () => {
      cancelled = true
    }
  }, [isVisible])

  // Horizontal scroll
  const scroll = (direction) => {
    if (!scrollRowRef.current) return
    const container = scrollRowRef.current
    const scrollAmount = container.clientWidth * 0.75
    container.scrollBy({
      left: direction === 'next' ? scrollAmount : -scrollAmount,
      behavior: 'smooth',
    })
  }

  const visibleItems = useMemo(
    () => filterUpcomingGiveaways(items, { liveFreeGames: freeGames, now }).slice(0, 10),
    [items, freeGames, now]
  )

  // Hide the whole section if there is nothing to show after loading
  if (!loading && visibleItems.length === 0 && isVisible) {
    return null
  }

  return (
    <section
      className="coming-soon-section"
      ref={sectionRef}
      aria-labelledby="coming-soon-heading"
    >
      <header className="coming-soon-section__header">
        <div className="coming-soon-section__header-left">
          <span className="coming-soon-section__kicker">On the radar</span>
          <h2 id="coming-soon-heading" className="coming-soon-section__title">
            Coming <em>Next</em>
          </h2>
          <p className="coming-soon-section__sub">Launches &amp; giveaways ahead</p>
        </div>

        <div className="coming-soon-section__controls">
          <div className="coming-soon-section__arrows">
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

          <button
            type="button"
            className="coming-soon-section__view-all"
            onClick={() => onNavigate('free')}
          >
            View all
          </button>
        </div>
      </header>

      {/* Skeletons on mount and while loading */}
      {(loading || !isVisible) && visibleItems.length === 0 && (
        <div className="coming-soon-section__row" aria-busy="true">
          {Array.from({ length: 10 }).map((_, i) => (
            <ComingSoonCardItem key={`coming-skel-${i}`} loading />
          ))}
        </div>
      )}

      {/* Scrollable Game Cards */}
      {visibleItems.length > 0 && (
        <div className="coming-soon-section__row" ref={scrollRowRef}>
          {visibleItems.map((item) => (
            <ComingSoonCardItem
              key={item.id || item.slug}
              item={item}
              deals={deals}
              now={now}
              getGameActions={getGameActions}
              onOpenGameDetail={onOpenGameDetail}
            />
          ))}
        </div>
      )}
    </section>
  )
}
