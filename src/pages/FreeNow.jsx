import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import '../styles/freeNowPage.css'
import FullBleedCard from '../components/cards/FullBleedCard.jsx'
import CustomSelect from '../components/CustomSelect.jsx'
import Pagination from '../components/Pagination.jsx'
import TimeLeft from '../components/TimeLeft.jsx'
import { buildCardImageCandidates } from '../lib/cardImages.js'
import { supabase } from '../lib/supabase.js'
import { fetchWithTimeout, loadSnapshot } from '../lib/snapshots.js'
import { useNow } from '../lib/nowStore.js'
import {
  FREE_PAGE_SIZE,
  cleanTitle,
  isMobile,
  normalizeStore,
  isActive,
  formatTimeLeft,
  formatStartsIn,
  formatWorthInr,
  mergeFreeSources,
  filterUpcomingGiveaways,
  sortFreeGames,
  paginateFreeItems,
  computeAlwaysFreeGenres,
  filterAndSortAlwaysFree,
  parseFreePageParams,
  serializeFreePageParams,
} from '../lib/freeGames.js'
import {
  CloseIcon,
  SearchIcon,
  ExternalLinkIcon,
  CheckIcon,
  HeartIcon,
  SendIcon as TelegramIcon,
  PcIcon as PcPlatformIcon,
  StoreIcon,
  CalendarIcon,
  RotateCcwIcon,
} from '../components/icons'

const GAMERPOWER_API = 'https://www.gamerpower.com/api/giveaways'
const CACHE_KEY = 'wishradar_free_v5'
const CACHE_MS = 10 * 60 * 1000 // 10 minutes
const DEFAULT_USD_TO_INR = 93
const SEARCH_DEBOUNCE_MS = 250

const CLAIM_TYPE_TABS = [
  { label: 'Games', value: 'games' },
  { label: 'DLC & loot', value: 'dlc' },
  { label: 'Early access', value: 'early' },
]

function getClaimTypeBucket(game) {
  const t = String(game?.type || 'Game').toLowerCase()
  if (t.includes('early') || t.includes('beta')) return 'early'
  if (t.includes('dlc') || t.includes('loot') || t === 'other') return 'dlc'
  return 'games'
}

function getClaimSecondaryBadge(game) {
  const t = String(game?.type || '').toLowerCase()
  if (t.includes('dlc')) return { label: 'DLC', className: 'wr-badge--tier-aa' }
  if (t.includes('loot') || t === 'other') return { label: 'Loot', className: 'wr-badge--top-pick' }
  if (t.includes('early') || t.includes('beta')) return { label: 'Early', className: 'wr-badge--accent' }
  return null
}

export function formatComingStartBadge(startDate) {
  if (!startDate) return 'TBA'
  const d = new Date(startDate)
  if (Number.isNaN(d.getTime())) return 'TBA'
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    day: 'numeric',
  }).format(d)
}

const STORE_CHIPS = [
  { label: 'All', value: 'all' },
  { label: 'Epic', value: 'epic' },
  { label: 'Steam', value: 'steam' },
  { label: 'EA Store', value: 'ea store' },
  { label: 'GOG', value: 'gog' },
  { label: 'itch.io', value: 'itch.io' },
  { label: 'IndieGala', value: 'indiegala' },
  { label: 'STOVE', value: 'stove' },
  { label: 'Meta Quest', value: 'meta quest' },
]

const SORT_OPTIONS = [
  { label: 'Ending soon', value: 'ending' },
  { label: 'Highest value', value: 'value' },
  { label: 'Recently added', value: 'recent' },
]

const ALWAYS_PLATFORM_OPTIONS = [
  { label: 'All platforms', value: 'all' },
  { label: 'PC', value: 'pc' },
  { label: 'Browser', value: 'browser' },
]

const ALWAYS_SORT_OPTIONS = [
  { label: 'Newest', value: 'newest' },
  { label: 'A–Z', value: 'az' },
  { label: 'Z–A', value: 'za' },
]

const FREE_SKELETON_BOTTOM = (
  <>
    <div className="free-card__skel-title lr-skeleton" />
    <div className="free-card__skel-meta lr-skeleton" />
    <div className="free-card__skel-worth lr-skeleton" />
    <div className="free-card__skel-cta lr-skeleton" />
  </>
)

// ─── FreeCard (Claim Now) ────────────────────────────────────────────────────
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
        className="free-card free-card--claim"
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

  const claimUrl =
    game.open_giveaway_url ||
    (game.slug && !/^[0-9a-f-]{30,}$/i.test(game.slug)
      ? `https://store.epicgames.com/p/${game.slug}`
      : '') ||
    game.gamerpower_url ||
    '#'

  const worthFormatted = formatWorthInr(game.worth || game.worthInr, fxRate)

  return (
    <FullBleedCard
      title={title}
      imageCandidates={candidates}
      imageResetKey={`${game.id || title}|${game.steamAppId || ''}`}
      className="free-card free-card--claim"
      testId="free-card"
      topRightCount={1}
      topLeft={
        <div className="free-card__tags">
          <span className="wr-badge wr-badge--free">Free</span>
          {secondaryBadge && (
            <span className={`wr-badge ${secondaryBadge.className}`}>
              {secondaryBadge.label}
            </span>
          )}
        </div>
      }
      topRight={
        <button
          type="button"
          className={`wr-icon-btn wr-icon-btn--sm wr-icon-btn--round ${actions.wishlisted ? 'is-on' : ''} ${actions.owned ? 'is-owned' : ''}`}
          aria-pressed={Boolean(actions.wishlisted)}
          aria-disabled={actions.owned}
          disabled={actions.owned}
          aria-label={actions.owned ? `${title} is in your library` : actions.wishlisted ? `Remove ${title} from wishlist` : `Add ${title} to wishlist`}
          title={actions.owned ? 'In library (owned)' : actions.wishlisted ? 'In wishlist' : 'Add to wishlist'}
          onClick={(e) => {
            e.stopPropagation()
            if (!actions.owned) actions.onToggleWishlist()
          }}
        >
          <HeartIcon size={15} />
        </button>
      }
    >
      {/* Row D: Title, max 2 lines, grows upward */}
      <h3 className="wr-title free-card__title-btn" title={title}>
        <button
          type="button"
          className="free-card__title-trigger"
          onClick={() => onGameOpen?.(title)}
        >
          {title}
        </button>
      </h3>

      {/* Row C: ONE non-wrapping meta line */}
      <div className="free-card__meta-row">
        <span className="wr-store-chip" title={store}>
          <StoreIcon store={store} size={13} />
          <span>{store}</span>
        </span>
        <span className="free-card__time-slot">
          <TimeLeft
            variant="chip"
            endDate={game.end_date || game.endDate}
            label={timeLeft.text}
            now={now}
          />
        </span>
      </div>

      {/* Row B: Worth value (struck through), fixed height */}
      <div className="free-card__worth-row">
        {worthFormatted ? (
          <span className="free-card__worth">
            Worth <del>{worthFormatted}</del>
          </span>
        ) : (
          <span className="free-card__worth-empty" aria-hidden="true" />
        )}
      </div>

      {/* Row A: Claim CTA + Owned check, fixed height */}
      <div className="free-card__actions" onClick={(e) => e.stopPropagation()}>
        <a
          href={claimUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="wr-cta free-card__claim-btn"
          aria-label={`Claim ${title} for free (opens in new tab)`}
        >
          Claim now <ExternalLinkIcon size={14} />
          <span className="sr-only"> (opens in new tab)</span>
        </a>

        <button
          type="button"
          className={`wr-icon-btn ${actions.owned ? 'is-on' : ''}`}
          onClick={(e) => {
            e.preventDefault()
            actions.onToggleOwned()
          }}
          aria-pressed={Boolean(actions.owned)}
          aria-label={actions.owned ? `Remove ${title} from owned` : `Mark ${title} as owned`}
          title={actions.owned ? 'Claimed / In your library' : 'I claimed this'}
        >
          <CheckIcon size={15} strokeWidth={2.4} />
        </button>
      </div>
    </FullBleedCard>
  )
})

// ─── Coming Soon Card (Epic Free Games Coming Next) ───────────────────────────
const ComingSoonCard = memo(function ComingSoonCard({
  game,
  now,
  getGameActions,
  onGameOpen,
  loading = false,
}) {
  const title = game ? cleanTitle(game.title) : ''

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
        className="free-card free-card--coming"
        skeletonBottom={FREE_SKELETON_BOTTOM}
      />
    )
  }

  if (!game) return null

  if (game.startDate) {
    const startMs = Date.parse(game.startDate)
    if (Number.isFinite(startMs) && startMs <= now) return null
  }

  const actions = getGameActions({
    title,
    platform: 'Epic Games',
    image: game.image,
    source: 'free-coming',
    sourceId: game.id,
  })

  const startBadge = formatComingStartBadge(game.startDate)
  const startsIn = formatStartsIn(game.startDate, now)
  const shortStartsIn = startsIn.replace(/^Starts in\s+/i, '') + (startsIn.startsWith('Starts in') ? ' left' : '')

  const epicUrl =
    game.slug && !/^[0-9a-f-]{30,}$/i.test(game.slug)
      ? `https://store.epicgames.com/p/${game.slug}`
      : `https://store.epicgames.com/browse?q=${encodeURIComponent(title)}`

  return (
    <FullBleedCard
      title={title}
      imageCandidates={candidates}
      imageResetKey={`${game.id || title}|${game.startDate || ''}`}
      className="free-card free-card--coming"
      testId="free-coming-card"
      topRightCount={1}
      topLeft={
        <div className="free-card__tags">
          <span
            className="wr-badge wr-badge--release"
            title={startBadge === 'TBA' ? 'Start date TBA' : `Starts ${startBadge}`}
            aria-label={startBadge === 'TBA' ? 'Start date TBA' : `Starts ${startBadge}`}
          >
            {startBadge !== 'TBA' && <CalendarIcon size={12} aria-hidden="true" />}
            <span>{startBadge}</span>
          </span>
        </div>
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
          title={actions.owned ? 'In library (owned)' : actions.wishlisted ? 'Saved to wishlist' : 'Add to wishlist'}
        >
          <HeartIcon size={15} />
        </button>
      }
    >
      {/* Row D: Title */}
      <h3 className="wr-title free-card__title-btn" title={title}>
        <button
          type="button"
          className="free-card__title-trigger"
          onClick={() => onGameOpen?.(title)}
        >
          {title}
        </button>
      </h3>

      {/* Row C: Store + Countdown chip */}
      <div className="free-card__meta-row">
        <span className="wr-store-chip">
          <StoreIcon store="Epic Games" size={13} />
          <span>Epic</span>
        </span>
        {game.startDate && (
          <span className="free-card__time-slot">
            <TimeLeft
              variant="chip"
              tone="calm"
              endDate={game.startDate}
              label={shortStartsIn}
              now={now}
            />
          </span>
        )}
      </div>

      {/* Row B: Short description */}
      <div className="free-card__worth-row">
        {game.description ? (
          <p className="free-card__desc-line" title={game.description}>
            {game.description}
          </p>
        ) : (
          <span className="free-card__worth-empty" aria-hidden="true" />
        )}
      </div>

      {/* Row A: CTA */}
      <div className="free-card__actions" onClick={(e) => e.stopPropagation()}>
        <a
          href={epicUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="wr-cta free-card__claim-btn"
          aria-label={`View ${title} on Epic (opens in new tab)`}
        >
          View on Epic <ExternalLinkIcon size={14} />
          <span className="sr-only"> (opens in new tab)</span>
        </a>
      </div>
    </FullBleedCard>
  )
})

// ─── Always Free Card ────────────────────────────────────────────────────────
const AlwaysFreeCard = memo(function AlwaysFreeCard({
  game,
  onGameOpen,
  loading = false,
}) {
  const candidates = useMemo(() => {
    if (!game) return []
    return buildCardImageCandidates({
      steamAppId: game.steamAppId,
      image: game.thumbnail || game.image,
    })
  }, [game])

  if (loading) {
    return (
      <FullBleedCard
        loading
        className="free-card free-card--always"
        skeletonBottom={FREE_SKELETON_BOTTOM}
      />
    )
  }

  if (!game) return null

  const playUrl = game.game_url || game.gameUrl || game.profileUrl || '#'
  const description = game.short_description || game.description || ''
  const rawPlatform = String(game.platform || 'PC')
  const shortPlatform = rawPlatform.toLowerCase().includes('web browser')
    ? rawPlatform.toLowerCase().includes('pc')
      ? 'PC · Web'
      : 'Browser'
    : 'PC'

  return (
    <FullBleedCard
      title={game.title}
      imageCandidates={candidates}
      imageResetKey={`${game.id || game.title}|${game.thumbnail || ''}`}
      className="free-card free-card--always"
      testId="always-free-card"
      topLeft={
        <div className="free-card__tags">
          <span className="wr-badge wr-badge--free">Always free</span>
        </div>
      }
    >
      {/* Row D: Title */}
      <h3 className="wr-title free-card__title-btn" title={game.title}>
        <button
          type="button"
          className="free-card__title-trigger"
          onClick={() => onGameOpen?.(game.title)}
        >
          {game.title}
        </button>
      </h3>

      {/* Row C: Platform + Genre single-line meta */}
      <div className="free-card__meta-row">
        <span className="wr-store-chip" title={rawPlatform}>
          <PcPlatformIcon size={13} />
          <span>{shortPlatform}</span>
        </span>
        {game.genre && (
          <span className="free-card__genre-chip" title={game.genre}>
            {game.genre}
          </span>
        )}
      </div>

      {/* Row B: 1-line description */}
      <div className="free-card__worth-row">
        {description ? (
          <p className="free-card__desc-line" title={description}>
            {description}
          </p>
        ) : (
          <span className="free-card__worth-empty" aria-hidden="true" />
        )}
      </div>

      {/* Row A: Play now CTA */}
      <div className="free-card__actions" onClick={(e) => e.stopPropagation()}>
        <a
          href={playUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="wr-cta free-card__claim-btn"
          aria-label={`Play ${game.title} (opens in new tab)`}
        >
          Play now <ExternalLinkIcon size={14} />
          <span className="sr-only"> (opens in new tab)</span>
        </a>
      </div>
    </FullBleedCard>
  )
})

// ─── Main Component ──────────────────────────────────────────────────────────
function titleKey(title = '') {
  return String(title).trim().toLocaleLowerCase()
}

export default function FreeNow({
  library = [],
  getGameActions = () => ({ owned: false, wishlisted: false, onToggleOwned: () => {}, onToggleWishlist: () => {} }),
  onAvailabilityChange = () => {},
  activeTab = 'claim',
  onTabChange,
  onGameOpen = () => {},
  session = null,
  onNavigate = () => {},
}) {
  const initialParams = useMemo(
    () => parseFreePageParams(typeof window !== 'undefined' ? window.location.search : ''),
    []
  )

  const [tab, setTab] = useState(activeTab || initialParams.tab)
  const [claimType, setClaimType] = useState(initialParams.claimType)
  const [store, setStore] = useState(initialParams.store)
  const [sort, setSort] = useState(initialParams.sort)
  const [fxRate, setFxRate] = useState(DEFAULT_USD_TO_INR)

  const [gamesPage, setGamesPage] = useState(initialParams.gamesPage)
  const [dlcPage, setDlcPage] = useState(initialParams.dlcPage)
  const [earlyPage, setEarlyPage] = useState(initialParams.earlyPage)
  const [comingPage, setComingPage] = useState(initialParams.comingPage)
  const [alwaysPage, setAlwaysPage] = useState(initialParams.alwaysPage)

  const [alwaysSearchInput, setAlwaysSearchInput] = useState(initialParams.alwaysSearch)
  const [alwaysSearch, setAlwaysSearch] = useState(initialParams.alwaysSearch)
  const [alwaysGenre, setAlwaysGenre] = useState(initialParams.alwaysGenre)
  const [alwaysPlatform, setAlwaysPlatform] = useState(initialParams.alwaysPlatform)
  const [alwaysSort, setAlwaysSort] = useState(initialParams.alwaysSort)

  const [games, setGames] = useState([])
  const [comingGames, setComingGames] = useState([])
  const [alwaysGames, setAlwaysGames] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showOwned, setShowOwned] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)

  const claimSectionRef = useRef(null)
  const comingSectionRef = useRef(null)
  const alwaysSectionRef = useRef(null)

  const [telegramConnected, setTelegramConnected] = useState(false)
  const [telegramDismissed, setTelegramDismissed] = useState(() => {
    try {
      return localStorage.getItem('wishradar_free_telegram_dismissed') === 'true'
    } catch {
      return false
    }
  })

  useEffect(() => {
    if (activeTab && activeTab !== tab) {
      setTab(activeTab)
    }
  }, [activeTab])

  const now = useNow()

  // Sync URL query params
  const syncUrlParams = useCallback((overrides = {}, push = false) => {
    if (typeof window === 'undefined') return
    const nextState = {
      tab,
      claimType,
      store,
      sort,
      gamesPage,
      dlcPage,
      earlyPage,
      comingPage,
      alwaysPage,
      alwaysSearch,
      alwaysGenre,
      alwaysPlatform,
      alwaysSort,
      ...overrides,
    }
    const qs = serializeFreePageParams(nextState)
    const path = window.location.pathname
    const targetUrl = qs ? `${path}${qs}` : path
    if (push) {
      window.history.pushState(nextState, '', targetUrl)
    } else {
      window.history.replaceState(nextState, '', targetUrl)
    }
  }, [
    tab,
    claimType,
    store,
    sort,
    gamesPage,
    dlcPage,
    earlyPage,
    comingPage,
    alwaysPage,
    alwaysSearch,
    alwaysGenre,
    alwaysPlatform,
    alwaysSort,
  ])

  // Restore state on browser Back/Forward
  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseFreePageParams(window.location.search)
      setTab(parsed.tab)
      setClaimType(parsed.claimType)
      setStore(parsed.store)
      setSort(parsed.sort)
      setGamesPage(parsed.gamesPage)
      setDlcPage(parsed.dlcPage)
      setEarlyPage(parsed.earlyPage)
      setComingPage(parsed.comingPage)
      setAlwaysPage(parsed.alwaysPage)
      setAlwaysSearchInput(parsed.alwaysSearch)
      setAlwaysSearch(parsed.alwaysSearch)
      setAlwaysGenre(parsed.alwaysGenre)
      setAlwaysPlatform(parsed.alwaysPlatform)
      setAlwaysSort(parsed.alwaysSort)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // Debounce Always Free search input (~250ms) and reset page to 1
  useEffect(() => {
    if (alwaysSearchInput === alwaysSearch) return undefined
    const timer = setTimeout(() => {
      setAlwaysSearch(alwaysSearchInput)
      setAlwaysPage(1)
      syncUrlParams({ alwaysSearch: alwaysSearchInput, alwaysPage: 1 })
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [alwaysSearchInput, alwaysSearch, syncUrlParams])

  const scrollToSection = (ref) => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleTabSelect = (nextTab) => {
    setTab(nextTab)
    onTabChange?.(nextTab)
    // Reset pages when switching tabs
    setGamesPage(1)
    setDlcPage(1)
    setEarlyPage(1)
    setComingPage(1)
    setAlwaysPage(1)
    syncUrlParams(
      {
        tab: nextTab,
        gamesPage: 1,
        dlcPage: 1,
        earlyPage: 1,
        comingPage: 1,
        alwaysPage: 1,
      },
      true
    )
  }

  const handleStoreSelect = (newStore) => {
    setStore(newStore)
    setGamesPage(1)
    setDlcPage(1)
    setEarlyPage(1)
    syncUrlParams({ store: newStore, gamesPage: 1, dlcPage: 1, earlyPage: 1 })
  }

  const handleSortSelect = (newSort) => {
    setSort(newSort)
    setGamesPage(1)
    setDlcPage(1)
    setEarlyPage(1)
    syncUrlParams({ sort: newSort, gamesPage: 1, dlcPage: 1, earlyPage: 1 })
  }

  // Telegram connection check
  useEffect(() => {
    let cancelled = false
    if (!session || !supabase) {
      setTelegramConnected(false)
      return undefined
    }

    supabase
      .from('telegram_connections')
      .select('user_id')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setTelegramConnected(Boolean(data))
      })
      .catch(() => {
        if (!cancelled) setTelegramConnected(false)
      })

    return () => {
      cancelled = true
    }
  }, [session])

  const dismissTelegram = () => {
    setTelegramDismissed(true)
    try {
      localStorage.setItem('wishradar_free_telegram_dismissed', 'true')
    } catch {
      // ignore
    }
  }

  // ─── Data Loading ───────────────────────────────────────────────────────────
  const loadData = async () => {
    setLoading(true)
    setError('')

    try {
      const cached = sessionStorage.getItem(CACHE_KEY)
      if (cached) {
        const { time, data, epicUpcoming: cachedUpcoming, alwaysList: cachedAlways, fxRate: cachedFx } = JSON.parse(cached)
        if (
          time &&
          Date.now() - time < CACHE_MS &&
          Array.isArray(data) &&
          data.length > 0 &&
          Array.isArray(cachedUpcoming) &&
          Array.isArray(cachedAlways)
        ) {
          if (Number.isFinite(cachedFx) && cachedFx > 0) setFxRate(cachedFx)
          setGames(data)
          onAvailabilityChange(data)
          setLastUpdated(time)
          setComingGames(cachedUpcoming)
          setAlwaysGames(cachedAlways)
          setLoading(false)
          return
        }
      }
    } catch {
      // ignore
    }

    let initialList = []
    let epicList = []
    let epicUpcoming = []
    let alwaysList = []
    let itadFreeList = []
    let resolvedFx = DEFAULT_USD_TO_INR
    let snapshotTimestamp = null

    try {
      const [gpSnapshotRes, epicSnapshotRes, itadSnapshotRes, alwaysRes, fxRes] = await Promise.allSettled([
        loadSnapshot('gamerpower-free-games'),
        loadSnapshot('epic-free-games'),
        loadSnapshot('itad-deals'),
        loadSnapshot('always-free-games'),
        loadSnapshot('fx-rates'),
      ])

      if (fxRes.status === 'fulfilled' && fxRes.value) {
        const rate = Number(fxRes.value?.rates?.INR)
        if (Number.isFinite(rate) && rate > 0) {
          resolvedFx = rate
          setFxRate(rate)
        }
      }

      if (gpSnapshotRes.status === 'fulfilled' && gpSnapshotRes.value) {
        const gpData = gpSnapshotRes.value
        if (Array.isArray(gpData.games)) initialList = gpData.games
        if (gpData.generatedAt) snapshotTimestamp = new Date(gpData.generatedAt).getTime()
      }

      if (epicSnapshotRes.status === 'fulfilled' && epicSnapshotRes.value) {
        const epicData = epicSnapshotRes.value
        if (Array.isArray(epicData.current)) epicList = epicData.current
        if (Array.isArray(epicData.upcoming)) {
          epicUpcoming = epicData.upcoming
          setComingGames(epicUpcoming)
        }
      }

      if (itadSnapshotRes.status === 'fulfilled' && itadSnapshotRes.value) {
        const itadData = itadSnapshotRes.value
        if (Array.isArray(itadData.free)) itadFreeList = itadData.free
      }

      if (alwaysRes.status === 'fulfilled' && alwaysRes.value) {
        const alwaysData = alwaysRes.value
        if (Array.isArray(alwaysData.games)) {
          alwaysList = alwaysData.games
          setAlwaysGames(alwaysList)
        }
      }

      const mergedInitial = mergeFreeSources({
        epicItems: epicList,
        gamerPowerItems: initialList,
        itadFreeItems: itadFreeList,
      })
      if (mergedInitial.length > 0) {
        setGames(mergedInitial)
        onAvailabilityChange(mergedInitial)
        if (snapshotTimestamp) setLastUpdated(snapshotTimestamp)
        setLoading(false)
      }
    } catch {
      // ignore snapshot error
    }

    try {
      const res = await fetchWithTimeout(GAMERPOWER_API)
      if (!res.ok) throw new Error(`Live API error: ${res.status}`)
      const liveData = await res.json()
      const liveList = Array.isArray(liveData) ? liveData : []

      if (liveList.length > 0) {
        const combined = mergeFreeSources({
          epicItems: epicList,
          gamerPowerItems: liveList,
          itadFreeItems: itadFreeList,
        })
        setGames(combined)
        onAvailabilityChange(combined)
        const nowMs = Date.now()
        setLastUpdated(nowMs)

        try {
          sessionStorage.setItem(
            CACHE_KEY,
            JSON.stringify({
              time: nowMs,
              data: combined,
              epicUpcoming,
              alwaysList,
              fxRate: resolvedFx,
            })
          )
        } catch {
          // ignore
        }
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.warn('[FreeNow] Live GamerPower refresh failed:', err?.message || err)
      }
      if (initialList.length === 0 && games.length === 0) {
        setError('Could not load free games right now. Check your internet connection.')
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  // ─── Claim Now Filtering & Pagination ───────────────────────────────────────
  const ownedTitles = useMemo(() => {
    const set = new Set()
    for (const game of library) {
      if (game?.title) set.add(titleKey(game.title))
    }
    return set
  }, [library])

  const activeClaimGames = useMemo(() => {
    return games.filter((game) => isActive(game, now) && !isMobile(game))
  }, [games, now])

  const typeCounts = useMemo(() => {
    const counts = { games: 0, dlc: 0, early: 0 }
    for (const g of activeClaimGames) {
      counts[getClaimTypeBucket(g)]++
    }
    return counts
  }, [activeClaimGames])

  const claimTabGames = useMemo(() => {
    return activeClaimGames.filter((g) => getClaimTypeBucket(g) === claimType)
  }, [activeClaimGames, claimType])

  const visibleStoreChips = useMemo(() => {
    const counts = {}
    for (const g of claimTabGames) {
      const s = normalizeStore(g).toLowerCase()
      counts[s] = (counts[s] || 0) + 1
    }
    return STORE_CHIPS.filter((chip) => chip.value === 'all' || (counts[chip.value] || 0) > 0)
  }, [claimTabGames])

  const filteredClaimGames = useMemo(() => {
    let result = claimTabGames
    if (store !== 'all') {
      result = result.filter((g) => normalizeStore(g).toLowerCase() === store.toLowerCase())
    }
    if (!showOwned && ownedTitles.size > 0) {
      result = result.filter((g) => !ownedTitles.has(titleKey(cleanTitle(g.title))))
    }
    return sortFreeGames(result, sort, now)
  }, [claimTabGames, store, showOwned, sort, now, ownedTitles])

  const activeClaimPage = claimType === 'dlc' ? dlcPage : claimType === 'early' ? earlyPage : gamesPage
  const pagedClaim = useMemo(
    () => paginateFreeItems(filteredClaimGames, activeClaimPage, FREE_PAGE_SIZE),
    [filteredClaimGames, activeClaimPage]
  )

  const handleClaimPageChange = (nextPage) => {
    if (claimType === 'dlc') {
      setDlcPage(nextPage)
      syncUrlParams({ dlcPage: nextPage }, true)
    } else if (claimType === 'early') {
      setEarlyPage(nextPage)
      syncUrlParams({ earlyPage: nextPage }, true)
    } else {
      setGamesPage(nextPage)
      syncUrlParams({ gamesPage: nextPage }, true)
    }
    scrollToSection(claimSectionRef)
  }

  const hiddenOwnedCount = useMemo(() => {
    if (ownedTitles.size === 0) return 0
    return claimTabGames.filter((g) => ownedTitles.has(titleKey(cleanTitle(g.title)))).length
  }, [claimTabGames, ownedTitles])

  // ─── Coming Next (Sorted by date, TBA last) & Pagination ────────────────────
  const sortedComingGames = useMemo(() => {
    const filtered = filterUpcomingGiveaways(comingGames, { liveFreeGames: games, now })
    return [...filtered].sort((a, b) => {
      const tsA = a.startDate ? Date.parse(a.startDate) : Infinity
      const tsB = b.startDate ? Date.parse(b.startDate) : Infinity
      const valA = Number.isFinite(tsA) ? tsA : Infinity
      const valB = Number.isFinite(tsB) ? tsB : Infinity
      return valA - valB
    })
  }, [comingGames, games, now])

  const pagedComing = useMemo(
    () => paginateFreeItems(sortedComingGames, comingPage, FREE_PAGE_SIZE),
    [sortedComingGames, comingPage]
  )

  const handleComingPageChange = (nextPage) => {
    setComingPage(nextPage)
    syncUrlParams({ comingPage: nextPage }, true)
    scrollToSection(comingSectionRef)
  }

  // ─── Always Free Search, Filters & Pagination ───────────────────────────────
  const alwaysGenresList = useMemo(() => computeAlwaysFreeGenres(alwaysGames), [alwaysGames])

  const filteredAlwaysGames = useMemo(
    () =>
      filterAndSortAlwaysFree(alwaysGames, {
        search: alwaysSearch,
        genre: alwaysGenre,
        platform: alwaysPlatform,
        sort: alwaysSort,
      }),
    [alwaysGames, alwaysSearch, alwaysGenre, alwaysPlatform, alwaysSort]
  )

  const pagedAlways = useMemo(
    () => paginateFreeItems(filteredAlwaysGames, alwaysPage, FREE_PAGE_SIZE),
    [filteredAlwaysGames, alwaysPage]
  )

  const handleAlwaysPageChange = (nextPage) => {
    setAlwaysPage(nextPage)
    syncUrlParams({ alwaysPage: nextPage }, true)
    scrollToSection(alwaysSectionRef)
  }

  const resetAlwaysFilters = () => {
    setAlwaysSearchInput('')
    setAlwaysSearch('')
    setAlwaysGenre('all')
    setAlwaysPlatform('all')
    setAlwaysSort('newest')
    setAlwaysPage(1)
    syncUrlParams({
      alwaysSearch: '',
      alwaysGenre: 'all',
      alwaysPlatform: 'all',
      alwaysSort: 'newest',
      alwaysPage: 1,
    })
  }

  const hasAlwaysFilters = Boolean(
    alwaysSearch.trim() || alwaysGenre !== 'all' || alwaysPlatform !== 'all' || alwaysSort !== 'newest'
  )

  // Dynamic header titles (Part 4: distinct non-repetitive headings)
  const tabMeta = {
    claim: { kicker: 'Free now', first: 'Claim', rest: 'Now' },
    coming: { kicker: 'Epic schedule', first: 'Free Games', rest: 'Coming Next' },
    always: { kicker: 'Free to play', first: 'Always', rest: 'Free' },
  }
  const currentMeta = tabMeta[tab] || tabMeta.claim

  const tabCounts = {
    claim: typeCounts[claimType],
    coming: sortedComingGames.length,
    always: filteredAlwaysGames.length,
  }

  const formattedUpdatedAgo = useMemo(() => {
    if (!lastUpdated) return null
    const diffMin = Math.max(0, Math.floor((now - lastUpdated) / 60000))
    if (diffMin === 0) return 'Updated just now'
    if (diffMin === 1) return 'Updated 1 min ago'
    if (diffMin < 60) return `Updated ${diffMin} min ago`
    const hours = Math.floor(diffMin / 60)
    return `Updated ${hours}h ago`
  }, [lastUpdated, now])

  return (
    <section className="free-page-redesign" data-testid="free-page">
      {/* ─── Header ─── */}
      <header className="free-header">
        <div className="free-header__titles">
          <span className="lr-section-heading__kicker">{currentMeta.kicker}</span>
          <div className="free-header__title-row">
            <h1>
              {currentMeta.first} <em>{currentMeta.rest}</em>
            </h1>
            {loading && tabCounts[tab] === 0 ? (
              <span className="lr-skeleton free-count-skeleton" aria-label="Loading count" />
            ) : (
              <span className="free-count-badge">{tabCounts[tab]} games</span>
            )}
          </div>
          {formattedUpdatedAgo && (
            <p className="free-header__sub">{formattedUpdatedAgo}</p>
          )}
        </div>

        {/* ─── Navigation Tabs ─── */}
        <div className="free-tabs" role="tablist" aria-label="Free games categories">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'claim'}
            className={`free-tab ${tab === 'claim' ? 'is-active' : ''}`}
            onClick={() => handleTabSelect('claim')}
          >
            Claim now
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'coming'}
            className={`free-tab ${tab === 'coming' ? 'is-active' : ''}`}
            onClick={() => handleTabSelect('coming')}
          >
            Coming Next
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'always'}
            className={`free-tab ${tab === 'always' ? 'is-active' : ''}`}
            onClick={() => handleTabSelect('always')}
          >
            Always free
          </button>
        </div>
      </header>

      {/* ─── Slim Telegram Strip ─── */}
      {!telegramConnected && !telegramDismissed && (
        <aside className="free-telegram-strip" aria-label="Telegram alerts notice">
          <div className="free-telegram-strip__left">
            <span className="free-telegram-strip__icon">
              <TelegramIcon />
            </span>
            <span className="free-telegram-strip__text">
              Get free-game alerts straight to Telegram so you never miss a giveaway.
            </span>
          </div>
          <div className="free-telegram-strip__actions">
            <button
              type="button"
              className="wr-cta free-telegram-strip__btn"
              onClick={() => onNavigate('account')}
            >
              Connect Telegram
            </button>
            <button
              type="button"
              className="wr-icon-btn wr-icon-btn--sm"
              onClick={dismissTelegram}
              aria-label="Dismiss Telegram prompt"
            >
              <CloseIcon size={16} />
            </button>
          </div>
        </aside>
      )}

      {/* ─── TAB 1: CLAIM NOW ─── */}
      {tab === 'claim' && (
        <div ref={claimSectionRef} className="free-section-anchor">
          <div className="free-toolbar">
            <div className="free-tabs free-type-tabs" role="tablist" aria-label="Offer type">
              {CLAIM_TYPE_TABS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  role="tab"
                  aria-selected={claimType === t.value}
                  className={`free-tab ${claimType === t.value ? 'is-active' : ''}`}
                  onClick={() => {
                    setClaimType(t.value)
                    setStore('all')
                    syncUrlParams({ claimType: t.value, store: 'all' })
                  }}
                >
                  {t.label}
                  {loading && typeCounts[t.value] === 0 ? (
                    <span className="lr-skeleton free-tab-count-skeleton" aria-hidden="true" />
                  ) : (
                    <span className="free-tab__count">{typeCounts[t.value]}</span>
                  )}
                </button>
              ))}
            </div>

            <div className="free-filter-row">
              {visibleStoreChips.map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  className={`wr-chip ${store === chip.value ? 'is-active' : ''}`}
                  onClick={() => handleStoreSelect(chip.value)}
                >
                  {chip.label}
                </button>
              ))}

              <CustomSelect
                options={SORT_OPTIONS}
                value={sort}
                ariaLabel="Sort free games"
                prefixLabel="Sort:"
                className="free-sort-dropdown"
                onChange={(nextSort) => handleSortSelect(nextSort)}
              />
            </div>

            {(hiddenOwnedCount > 0 || store !== 'all' || sort !== 'ending' || showOwned) && (
              <div className="free-filter-row free-filter-row--meta">
                {hiddenOwnedCount > 0 && (
                  <div className="free-owned-toggle-line">
                    <span>{hiddenOwnedCount} owned {hiddenOwnedCount === 1 ? 'game' : 'games'} hidden</span>
                    <button
                      type="button"
                      className="free-owned-toggle-btn"
                      onClick={() => setShowOwned(!showOwned)}
                      aria-pressed={showOwned}
                    >
                      {showOwned ? 'Hide' : 'Show'}
                    </button>
                  </div>
                )}

                {(store !== 'all' || sort !== 'ending' || showOwned) && (
                  <button
                    type="button"
                    className="free-active-reset-btn"
                    onClick={() => {
                      handleStoreSelect('all')
                      handleSortSelect('ending')
                      setShowOwned(false)
                    }}
                    title="Reset filters to default"
                  >
                    <RotateCcwIcon size={12} strokeWidth={2.5} />
                    Reset filters
                  </button>
                )}
              </div>
            )}
          </div>

          {error && (
            <div className="free-error-box" role="alert">
              <p>{error}</p>
              <button type="button" onClick={loadData} className="free-retry-btn">
                Retry
              </button>
            </div>
          )}

          {loading && games.length === 0 ? (
            <div className="free-grid" aria-busy="true">
              {Array.from({ length: FREE_PAGE_SIZE }).map((_, i) => (
                <FreeCard key={`claim-skel-${i}`} loading />
              ))}
            </div>
          ) : pagedClaim.items.length > 0 ? (
            <>
              <div className="free-grid">
                {pagedClaim.items.map((game) => (
                  <FreeCard
                    key={game.id || game.title}
                    game={game}
                    now={now}
                    fxRate={fxRate}
                    getGameActions={getGameActions}
                    onGameOpen={onGameOpen}
                  />
                ))}
              </div>
              <Pagination
                currentPage={pagedClaim.currentPage}
                totalPages={pagedClaim.totalPages}
                onPageChange={handleClaimPageChange}
                ariaLabel={`${claimType} giveaways pagination`}
                showFirstLast
                showGoTo
              />
            </>
          ) : (
            !loading &&
            !error && (
              <div className="free-empty-state">
                <h3 className="free-empty-title">No free games in this filter</h3>
                <p className="free-empty-desc">
                  Try switching store chips to &ldquo;All&rdquo; or reveal your owned games.
                </p>
                <button
                  type="button"
                  className="free-reset-btn"
                  onClick={() => {
                    handleStoreSelect('all')
                    setShowOwned(true)
                  }}
                >
                  Reset filters
                </button>
              </div>
            )
          )}
        </div>
      )}

      {/* ─── TAB 2: FREE GAMES COMING NEXT ─── */}
      {tab === 'coming' && (
        <div ref={comingSectionRef} className="free-section-anchor">
          {loading && comingGames.length === 0 ? (
            <div className="free-grid free-grid--coming" aria-busy="true">
              {Array.from({ length: FREE_PAGE_SIZE }).map((_, i) => (
                <ComingSoonCard key={`coming-skel-${i}`} loading />
              ))}
            </div>
          ) : pagedComing.items.length > 0 ? (
            <>
              <div className="free-grid free-grid--coming">
                {pagedComing.items.map((game) => (
                  <ComingSoonCard
                    key={game.id || game.title}
                    game={game}
                    now={now}
                    getGameActions={getGameActions}
                    onGameOpen={onGameOpen}
                  />
                ))}
              </div>
              <Pagination
                currentPage={pagedComing.currentPage}
                totalPages={pagedComing.totalPages}
                onPageChange={handleComingPageChange}
                ariaLabel="Coming next pagination"
                showFirstLast
                showGoTo
              />
            </>
          ) : (
            <div className="free-empty-state">
              <h3 className="free-empty-title">No upcoming giveaways confirmed</h3>
              <p className="free-empty-desc">
                Epic Games announces upcoming free games weekly. Check back on Thursday!
              </p>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 3: ALWAYS FREE ─── */}
      {tab === 'always' && (
        <div ref={alwaysSectionRef} className="free-section-anchor">
          <div className="free-toolbar free-toolbar--always-upgraded">
            <div className="free-always-controls-row">
              <div className="wr-input free-always-search">
                <SearchIcon size={16} />
                <input
                  type="text"
                  value={alwaysSearchInput}
                  onChange={(e) => setAlwaysSearchInput(e.target.value)}
                  placeholder={`Search ${alwaysGames.length || 416} free games`}
                  aria-label="Search always-free games"
                />
                {alwaysSearchInput && (
                  <button
                    type="button"
                    className="free-search-clear"
                    onClick={() => {
                      setAlwaysSearchInput('')
                      setAlwaysSearch('')
                      setAlwaysPage(1)
                      syncUrlParams({ alwaysSearch: '', alwaysPage: 1 })
                    }}
                    aria-label="Clear search"
                  >
                    <CloseIcon size={14} />
                  </button>
                )}
              </div>

              <CustomSelect
                options={alwaysGenresList}
                value={alwaysGenre}
                ariaLabel="Filter by genre"
                className="free-always-dropdown"
                onChange={(nextGenre) => {
                  setAlwaysGenre(nextGenre)
                  setAlwaysPage(1)
                  syncUrlParams({ alwaysGenre: nextGenre, alwaysPage: 1 })
                }}
              />

              <CustomSelect
                options={ALWAYS_PLATFORM_OPTIONS}
                value={alwaysPlatform}
                ariaLabel="Filter by platform"
                className="free-always-dropdown free-always-dropdown--sm"
                onChange={(nextPlatform) => {
                  setAlwaysPlatform(nextPlatform)
                  setAlwaysPage(1)
                  syncUrlParams({ alwaysPlatform: nextPlatform, alwaysPage: 1 })
                }}
              />

              <CustomSelect
                options={ALWAYS_SORT_OPTIONS}
                value={alwaysSort}
                ariaLabel="Sort always-free games"
                prefixLabel="Sort:"
                className="free-always-dropdown free-always-dropdown--sm"
                onChange={(nextSort) => {
                  setAlwaysSort(nextSort)
                  setAlwaysPage(1)
                  syncUrlParams({ alwaysSort: nextSort, alwaysPage: 1 })
                }}
              />

              <span className="wr-count-pill free-always-result-count" aria-live="polite">
                {filteredAlwaysGames.length} {filteredAlwaysGames.length === 1 ? 'game' : 'games'}
              </span>
            </div>

            {hasAlwaysFilters && (
              <div className="free-active-filters" aria-label="Active filters">
                {alwaysSearch.trim() && (
                  <button
                    type="button"
                    className="free-filter-pill"
                    onClick={() => {
                      setAlwaysSearchInput('')
                      setAlwaysSearch('')
                      setAlwaysPage(1)
                      syncUrlParams({ alwaysSearch: '', alwaysPage: 1 })
                    }}
                  >
                    <span>Search: &ldquo;{alwaysSearch.trim()}&rdquo;</span>
                    <CloseIcon size={12} />
                  </button>
                )}
                {alwaysGenre !== 'all' && (
                  <button
                    type="button"
                    className="free-filter-pill"
                    onClick={() => {
                      setAlwaysGenre('all')
                      setAlwaysPage(1)
                      syncUrlParams({ alwaysGenre: 'all', alwaysPage: 1 })
                    }}
                  >
                    <span>Genre: {alwaysGenre}</span>
                    <CloseIcon size={12} />
                  </button>
                )}
                {alwaysPlatform !== 'all' && (
                  <button
                    type="button"
                    className="free-filter-pill"
                    onClick={() => {
                      setAlwaysPlatform('all')
                      setAlwaysPage(1)
                      syncUrlParams({ alwaysPlatform: 'all', alwaysPage: 1 })
                    }}
                  >
                    <span>Platform: {alwaysPlatform === 'pc' ? 'PC' : 'Browser'}</span>
                    <CloseIcon size={12} />
                  </button>
                )}
                {alwaysSort !== 'newest' && (
                  <button
                    type="button"
                    className="free-filter-pill"
                    onClick={() => {
                      setAlwaysSort('newest')
                      setAlwaysPage(1)
                      syncUrlParams({ alwaysSort: 'newest', alwaysPage: 1 })
                    }}
                  >
                    <span>Sort: {ALWAYS_SORT_OPTIONS.find((o) => o.value === alwaysSort)?.label}</span>
                    <CloseIcon size={12} />
                  </button>
                )}
                <button
                  type="button"
                  className="free-active-reset-btn"
                  onClick={resetAlwaysFilters}
                >
                  Clear all
                </button>
              </div>
            )}
          </div>

          {loading && alwaysGames.length === 0 ? (
            <div className="free-grid free-grid--always" aria-busy="true">
              {Array.from({ length: FREE_PAGE_SIZE }).map((_, i) => (
                <AlwaysFreeCard key={`always-skel-${i}`} loading />
              ))}
            </div>
          ) : pagedAlways.items.length > 0 ? (
            <>
              <div className="free-grid free-grid--always">
                {pagedAlways.items.map((game) => (
                  <AlwaysFreeCard
                    key={game.id || game.title}
                    game={game}
                    onGameOpen={onGameOpen}
                  />
                ))}
              </div>

              <Pagination
                currentPage={pagedAlways.currentPage}
                totalPages={pagedAlways.totalPages}
                onPageChange={handleAlwaysPageChange}
                ariaLabel="Always free games pagination"
                showFirstLast
                showGoTo
              />
            </>
          ) : (
            <div className="free-empty-state">
              <h3 className="free-empty-title">
                {alwaysSearch.trim()
                  ? `No games match '${alwaysSearch.trim()}'`
                  : 'No always-free games found'}
              </h3>
              <p className="free-empty-desc">
                Try adjusting your search, genre, or platform filters.
              </p>
              <button
                type="button"
                className="free-reset-btn"
                onClick={resetAlwaysFilters}
              >
                Reset filters
              </button>
            </div>
          )}
        </div>
      )}

      <footer className="free-attribution">
        Data:{' '}
        <a href="https://www.gamerpower.com/api-read" target="_blank" rel="noopener noreferrer">
          GamerPower
        </a>{' '}
        &middot;{' '}
        <a href="https://www.freetogame.com/api-doc" target="_blank" rel="noopener noreferrer">
          FreeToGame
        </a>
      </footer>
    </section>
  )
}
