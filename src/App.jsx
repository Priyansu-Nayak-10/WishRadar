import { Suspense, lazy, useCallback, useEffect, useRef, useState, useMemo } from 'react'
import Footer from './components/Footer'
import useLocalStorage from './hooks/useLocalStorage'
import { hasSupabaseConfig, supabase } from './lib/supabase'
import ErrorBoundary from './components/ErrorBoundary'
import InstallAppBanner from './components/InstallAppBanner'
import SwUpdateBanner from './components/SwUpdateBanner'
import { useDeals } from './lib/dealsData'
import { loadSnapshot } from './lib/snapshots'
import HeaderSearch from './components/HeaderSearch'
import SaleHeaderButton from './components/SaleHeaderButton'
import LibraryHeaderButton from './components/LibraryHeaderButton'
import { BrandLogo } from './components/BrandLogo'
import Avatar from './components/Avatar'
import { getCachedProfile, setCachedProfile, getDefaultDisplayName, DEFAULT_AVATAR_ID } from './lib/profileValidation'
import { clearUserLocalData } from './lib/clearUserLocalData'
import { titleKey } from './lib/wishlistAlerts'
import { mergeFreeSources } from './lib/freeGames'
import {
  CompassIcon,
  GiftIcon,
  TagIcon,
  LibraryIcon,
  HeartIcon,
  NewspaperIcon,
  AccountIcon,
} from './components/icons'
import './App.css'
import './styles/appShell.css'
import './styles/cardSystem.css'

// Route-level code-splitting: lazy load pages and heavy overlays
const loadGameDetailModal = () => import('./components/GameDetailModal')
const GameDetailModal = lazy(loadGameDetailModal)
const Discover = lazy(() => import('./pages/Discover'))
const FreeNow = lazy(() => import('./pages/FreeNow'))
const Deals = lazy(() => import('./pages/Deals'))
const SalesPage = lazy(() => import('./pages/SalesPage'))
const Wishlist = lazy(() => import('./pages/Wishlist'))
const News = lazy(() => import('./pages/News'))
const Account = lazy(() => import('./pages/Account'))
const Library = lazy(() => import('./pages/Library'))
import LandingPage from './pages/LandingPage'
const AuthPage = lazy(() => import('./pages/AuthPage'))
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'))
const TermsOfService = lazy(() => import('./pages/TermsOfService'))
const DataDeletion = lazy(() => import('./pages/DataDeletion'))

function RouteFallback() {
  const [showSpinner, setShowSpinner] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setShowSpinner(true), 150)
    return () => window.clearTimeout(id)
  }, [])
  return (
    <div className="lr-page-loader" role="status" aria-label="Loading page">
      {showSpinner && <div className="lr-page-loader__spinner" />}
    </div>
  )
}


const TABS = [
  { id: 'discover', label: 'Home' },
  { id: 'free', label: 'Free Now' },
  { id: 'deals', label: 'Deals' },
  { id: 'wishlist', label: 'Wishlist' },
  { id: 'news', label: 'News' },
]

const TAB_ICON_COMPONENTS = {
  free: GiftIcon,
  discover: CompassIcon,
  deals: TagIcon,
  library: LibraryIcon,
  wishlist: HeartIcon,
  news: NewspaperIcon,
  account: AccountIcon,
}

function mergeSavedGames(localGames, databaseRows, listType, keepLocalOnly = true) {
  const localMap = new Map()

  if (Array.isArray(localGames)) {
    for (const game of localGames) {
      if (!game) continue
      const title = game.title || game.name
      if (!title) continue
      localMap.set(titleKey(title), { ...game, title, notify: game.notify !== false })
    }
  }

  const merged = keepLocalOnly ? new Map(localMap) : new Map()

  if (Array.isArray(databaseRows)) {
    for (const row of databaseRows) {
      if (!row || row.list_type !== listType || !row.title) continue
      const key = titleKey(row.title)
      const existing = localMap.get(key)
      merged.set(key, {
        title: row.title,
        platform: row.platform || '',
        image: row.image || '',
        notes: row.notes || '',
        source: row.source || '',
        sourceId: row.source_id || '',
        notify: row.notify !== false,
        lastAlertedAt: row.last_alerted_at || null,
        lastAlertedDiscount: row.last_alerted_discount ?? null,
        lastAlertedPrice: row.last_alerted_price ?? null,
        addedAt: existing?.addedAt || (row.created_at ? new Date(row.created_at).getTime() : undefined),
      })
    }
  }

  return [...merged.values()]
}

function toDatabaseRow(game, listType, userId) {
  const title = game?.title || game?.name || ''
  return {
    user_id: userId,
    list_type: listType,
    title,
    platform: game?.platform || '',
    image: game?.image || game?.background_image || game?.thumbnail || '',
    notes: game?.notes || '',
    source: game?.source || '',
    source_id: game?.sourceId || game?.source_id || '',
    notify: game?.notify !== false,
  }
}

const KNOWN_ROUTE_TABS = new Set([
  'discover', 'free', 'deals', 'sales', 'library', 'wishlist', 'news', 'account',
  'search', 'signin', 'signup', 'forgot', 'privacy', 'terms', 'data-deletion',
])

function resolveInitialRouteTab() {
  if (typeof window === 'undefined') return 'discover'
  const pathTab = window.location.pathname.replace(/^\/+|\/+$/g, '')
  const rawHash = window.location.hash.split('&')[0].replace(/^#\/?/, '').split('=')[0]
  const hashTab = rawHash.replace(/^\/+|\/+$/g, '')
  const route = pathTab || hashTab || 'discover'
  if (route === 'coming' || route === 'always') return 'free'
  if (route === 'wishlist') {
    const urlParams = new URLSearchParams(window.location.search)
    if (urlParams.get('tab') === 'owned' || rawHash === 'owned') return 'library'
  }
  return KNOWN_ROUTE_TABS.has(route) ? route : 'not-found'
}

export default function App() {
  const [tab, setTab] = useState(() => resolveInitialRouteTab())
  const [ownedGames, setOwnedGames] = useLocalStorage('wishradar_library', [])
  const [wishlist, setWishlist] = useLocalStorage('wishradar_wishlist', [])
  const [availableFreeGames, setAvailableFreeGames] = useState([])
  const [session, setSession] = useState(null)
  const [submittedSearch, setSubmittedSearch] = useState('')
  const [submittedCategory, setSubmittedCategory] = useState('All')
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const accountMenuRef = useRef(null)
  const [syncError, setSyncError] = useState(false)
  const [syncingLists, setSyncingLists] = useState(false)
  const [userProfile, setUserProfile] = useState(() => getCachedProfile())
  const [appToast, setAppToast] = useState(null)
  const toastTimeoutRef = useRef(null)

  const showToast = useCallback((message, onUndo) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current)
    setAppToast({ message, onUndo })
    toastTimeoutRef.current = setTimeout(() => {
      setAppToast(null)
    }, 5000)
  }, [])

  const closeToast = useCallback(() => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current)
    setAppToast(null)
  }, [])

  useEffect(() => {
    if (!session || !supabase) {
      if (!session) setUserProfile(null)
      return
    }
    let cancelled = false
    // If cached profile belongs to this session, load it immediately into state
    const cached = getCachedProfile(session.user.id)
    if (cached) {
      setUserProfile(cached)
    }

    supabase
      .from('profiles')
      .select('display_name, avatar_id')
      .eq('id', session.user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error) return
        if (data) {
          const prof = {
            displayName: data.display_name || getDefaultDisplayName(session.user),
            avatarId: data.avatar_id || DEFAULT_AVATAR_ID,
          }
          setUserProfile(prof)
          setCachedProfile(prof, session.user.id)
        } else {
          const fallbackProf = {
            displayName: getDefaultDisplayName(session.user),
            avatarId: DEFAULT_AVATAR_ID,
          }
          setUserProfile(fallbackProf)
          setCachedProfile(fallbackProf, session.user.id)
        }
      })
    return () => {
      cancelled = true
    }
  }, [session])

  // Game detail modal state
  const [selectedGameForModal, setSelectedGameForModal] = useState(null)
  const gameModalTriggerRef = useRef(null)

  const handleOpenGameDetail = useCallback((game, triggerEl) => {
    if (triggerEl) {
      gameModalTriggerRef.current = triggerEl
    }
    setSelectedGameForModal(game)
  }, [])

  const handleCloseGameDetail = useCallback(() => {
    setSelectedGameForModal(null)
  }, [])

  // Preload GameDetailModal chunk on idle or on first hover/focus of a game card
  useEffect(() => {
    let preloaded = false
    const preload = () => {
      if (preloaded) return
      preloaded = true
      loadGameDetailModal()
      document.removeEventListener('pointerover', onCardInteract, true)
      document.removeEventListener('focusin', onCardInteract, true)
    }
    const onCardInteract = (event) => {
      if (
        event.target?.closest?.(
          '.wr-card, .deal-card-redesign, .popular-game-card, .coming-game-card, .search-game-card, .free-card, .wishlist-card, .library-card'
        )
      ) {
        preload()
      }
    }
    document.addEventListener('pointerover', onCardInteract, true)
    document.addEventListener('focusin', onCardInteract, true)

    let idleId
    let timerId
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(preload, { timeout: 2500 })
    } else {
      timerId = window.setTimeout(preload, 2000)
    }

    return () => {
      document.removeEventListener('pointerover', onCardInteract, true)
      document.removeEventListener('focusin', onCardInteract, true)
      if (idleId !== undefined && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId)
      }
      if (timerId !== undefined) {
        window.clearTimeout(timerId)
      }
    }
  }, [])

  // Static snapshot sources for offer resolution (skip on Landing/Auth pages)
  const isAuthOrLanding = (tab === 'signin' || tab === 'signup' || tab === 'forgot') || (!session && tab === 'discover')
  const { deals } = useDeals({ enabled: !isAuthOrLanding })
  const [staticFreeGames, setStaticFreeGames] = useState({ currentFreeGames: [], alwaysFreeGames: [] })

  useEffect(() => {
    if (isAuthOrLanding) return undefined
    let cancelled = false
    async function loadSnapshots() {
      try {
        const [epicRes, gpRes, alwaysRes] = await Promise.allSettled([
          loadSnapshot('epic-free-games'),
          loadSnapshot('gamerpower-free-games'),
          loadSnapshot('always-free-games'),
        ])
        const epicItems =
          epicRes.status === 'fulfilled' && Array.isArray(epicRes.value?.current)
            ? epicRes.value.current
            : []
        const gpItems =
          gpRes.status === 'fulfilled' && Array.isArray(gpRes.value?.games)
            ? gpRes.value.games
            : []
        const freeList = mergeFreeSources({ epicItems, gamerPowerItems: gpItems })
        const alwaysList =
          alwaysRes.status === 'fulfilled' && Array.isArray(alwaysRes.value?.games)
            ? alwaysRes.value.games
            : []
        if (!cancelled) {
          setStaticFreeGames({ currentFreeGames: freeList, alwaysFreeGames: alwaysList })
        }
      } catch {
        // Graceful fallback
      }
    }
    loadSnapshots()
    return () => {
      cancelled = true
    }
  }, [isAuthOrLanding])

  const modalSources = useMemo(() => ({
    currentFreeGames: staticFreeGames.currentFreeGames,
    alwaysFreeGames: staticFreeGames.alwaysFreeGames,
    deals: deals || [],
  }), [staticFreeGames, deals])

  const [freeTab, setFreeTab] = useState('claim')
  const activeNavTab = TABS.some((item) => item.id === tab) ? tab : undefined

  useEffect(() => {
    if (!hasSupabaseConfig || !supabase) return undefined

    let prevSession = null
    supabase.auth.getSession().then(({ data }) => {
      prevSession = data.session
      setSession(data.session)
    })
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      const previousUserId = prevSession?.user?.id
      const nextUserId = nextSession?.user?.id
      if (previousUserId && previousUserId !== nextUserId) {
        clearUserLocalData()
        setOwnedGames([])
        setWishlist([])
        setUserProfile(null)
      }
      prevSession = nextSession
      setSession(nextSession)
    })
    return () => data.subscription.unsubscribe()
  }, [setOwnedGames, setWishlist])

  // Idempotent duplicate cleaner: if any game exists in both library and wishlist,
  // library (owned) wins. Remove the duplicate from wishlist locally and in Supabase.
  useEffect(() => {
    if (!Array.isArray(ownedGames) || !Array.isArray(wishlist) || ownedGames.length === 0 || wishlist.length === 0) {
      return
    }

    const ownedKeys = new Set(ownedGames.map((g) => titleKey(g?.title || g?.name)).filter(Boolean))
    const duplicates = wishlist.filter((g) => ownedKeys.has(titleKey(g?.title || g?.name)))

    if (duplicates.length > 0) {
      const cleanWishlist = wishlist.filter((g) => !ownedKeys.has(titleKey(g?.title || g?.name)))
      if (import.meta.env?.DEV) {
        console.log(`[WishRadar] Cleaned ${duplicates.length} duplicate game(s) from wishlist (owned wins).`)
      }
      setWishlist(cleanWishlist)

      if (session && supabase) {
        queueMicrotask(async () => {
          try {
            for (const dup of duplicates) {
              const k = titleKey(dup?.title || dup?.name)
              if (k) {
                await supabase
                  .from('saved_games')
                  .delete()
                  .eq('user_id', session.user.id)
                  .eq('list_type', 'wishlist')
                  .eq('title_key', k)
              }
            }
          } catch (err) {
            console.error('Could not clean wishlist duplicates in Supabase:', err.message)
          }
        })
      }
    }
  }, [ownedGames, wishlist, session, setWishlist])

  useEffect(() => {
    if (!session || !supabase) return undefined

    let cancelled = false

    async function syncSavedGames() {
      if (!cancelled) setSyncingLists(true)
      try {
        const { data: rows, error } = await supabase
          .from('saved_games')
          .select('*')
          .eq('user_id', session.user.id)

        if (error) throw error

        let localLibrary = []
        let localWishlist = []
        try {
          localLibrary = JSON.parse(window.localStorage.getItem('wishradar_library') || '[]')
          localWishlist = JSON.parse(window.localStorage.getItem('wishradar_wishlist') || '[]')
        } catch {
          // Keep database rows when local JSON is unavailable or invalid.
        }

        let savedGamesOwner = null
        try {
          savedGamesOwner = window.localStorage.getItem('wishradar_saved_games_owner')
        } catch {
          // Treat unavailable ownership metadata as an empty local cache.
        }
        if (!savedGamesOwner) {
          try {
            const cachedProfile = JSON.parse(window.localStorage.getItem('wishradar_user_profile') || 'null')
            savedGamesOwner = cachedProfile?.userId || null
          } catch {
            // Legacy or invalid profile cache has no trustworthy owner.
          }
        }
        if (savedGamesOwner && savedGamesOwner !== 'guest' && savedGamesOwner !== session.user.id) {
          localLibrary = []
          localWishlist = []
          try {
            window.localStorage.removeItem('wishradar_library')
            window.localStorage.removeItem('wishradar_wishlist')
          } catch {
            // The cloud remains authoritative when browser storage is unavailable.
          }
          if (!cancelled) {
            setOwnedGames([])
            setWishlist([])
          }
        }

        const databaseRows = Array.isArray(rows) ? rows : []
        const syncMarkerKey = `wishradar_synced_${session.user.id}`
        let isFirstSync = false
        try {
          isFirstSync = window.localStorage.getItem(syncMarkerKey) !== 'true'
        } catch {
          // If storage is blocked, default to false (treat Supabase as source of truth)
        }

        if (isFirstSync) {
          const mergedLibrary = mergeSavedGames(localLibrary, databaseRows, 'library', true)
          const rawMergedWishlist = mergeSavedGames(localWishlist, databaseRows, 'wishlist', true)

          // Deduplicate: remove any games from wishlist that exist in library
          const libKeys = new Set(mergedLibrary.map((g) => titleKey(g?.title || g?.name)).filter(Boolean))
          const mergedWishlist = rawMergedWishlist.filter((g) => !libKeys.has(titleKey(g?.title || g?.name)))
          const dupsRemoved = rawMergedWishlist.length - mergedWishlist.length
          if (dupsRemoved > 0) {
            if (import.meta.env?.DEV) {
              console.log(`[WishRadar] Cleaned ${dupsRemoved} duplicate game(s) during initial cloud sync (owned wins).`)
            }
          }

          if (!cancelled) {
            setOwnedGames(mergedLibrary)
            setWishlist(mergedWishlist)
          }

          const migrationRows = [
            ...mergedLibrary.map((game) => toDatabaseRow(game, 'library', session.user.id)),
            ...mergedWishlist.map((game) => toDatabaseRow(game, 'wishlist', session.user.id)),
          ]
          if (migrationRows.length > 0) {
            const { error: upsertError } = await supabase
              .from('saved_games')
              .upsert(migrationRows, { onConflict: 'user_id,list_type,title_key' })
            if (upsertError) throw upsertError
          }

          // If any duplicates were in database as wishlist, delete them from Supabase
          if (dupsRemoved > 0) {
            const dups = rawMergedWishlist.filter((g) => libKeys.has(titleKey(g?.title || g?.name)))
            for (const d of dups) {
              const k = titleKey(d?.title || d?.name)
              if (k) {
                await supabase
                  .from('saved_games')
                  .delete()
                  .eq('user_id', session.user.id)
                  .eq('list_type', 'wishlist')
                  .eq('title_key', k)
              }
            }
          }

          try {
            window.localStorage.setItem(syncMarkerKey, 'true')
            window.localStorage.setItem('wishradar_saved_games_owner', session.user.id)
          } catch {}
        } else {
          const cloudLibrary = mergeSavedGames(localLibrary, databaseRows, 'library', false)
          const rawCloudWishlist = mergeSavedGames(localWishlist, databaseRows, 'wishlist', false)

          // Deduplicate: remove any games from wishlist that exist in library
          const libKeys = new Set(cloudLibrary.map((g) => titleKey(g?.title || g?.name)).filter(Boolean))
          const cloudWishlist = rawCloudWishlist.filter((g) => !libKeys.has(titleKey(g?.title || g?.name)))
          const dupsRemoved = rawCloudWishlist.length - cloudWishlist.length
          if (dupsRemoved > 0) {
            if (import.meta.env?.DEV) {
              console.log(`[WishRadar] Cleaned ${dupsRemoved} duplicate game(s) during cloud sync (owned wins).`)
            }
            // Clean Supabase wishlist duplicate rows in background
            queueMicrotask(async () => {
              const dups = rawCloudWishlist.filter((g) => libKeys.has(titleKey(g?.title || g?.name)))
              for (const d of dups) {
                const k = titleKey(d?.title || d?.name)
                if (k) {
                  await supabase
                    .from('saved_games')
                    .delete()
                    .eq('user_id', session.user.id)
                    .eq('list_type', 'wishlist')
                    .eq('title_key', k)
                }
              }
            })
          }

          if (!cancelled) {
            setOwnedGames(cloudLibrary)
            setWishlist(cloudWishlist)
          }
          try {
            window.localStorage.setItem('wishradar_saved_games_owner', session.user.id)
          } catch {}
        }
      } catch (error) {
        console.error('Could not sync saved games:', error.message)
      } finally {
        if (!cancelled) setSyncingLists(false)
      }
    }

    syncSavedGames()
    return () => {
      cancelled = true
    }
  }, [session, setOwnedGames, setWishlist])

  useEffect(() => {
    const knownTabs = [
      'discover', 'free', 'deals', 'sales', 'library', 'wishlist', 'news', 'account', 'search', 'signin', 'signup', 'forgot',
      'privacy', 'terms', 'data-deletion',
    ]
    function readRoute() {
      const pathTab = window.location.pathname.replace(/^\/+|\/+$/g, '')
      const rawHash = window.location.hash.split('&')[0].replace(/^#\/?/, '').split('=')[0]
      const hashTab = rawHash.replace(/^\/+|\/+$/g, '')
      const route = pathTab || hashTab || 'discover'

      if (route === 'coming' || route === 'always') {
        const nextFreeTab = route
        setFreeTab(nextFreeTab)
        setTab('free')
        document.title = 'Free Games | WishRadar'
        window.history.replaceState({}, '', `/free?tab=${nextFreeTab}`)
        return
      }

      if (route === 'signin' || route === 'signup' || route === 'forgot') {
        setTab(route)
        document.title = route === 'signup' ? 'Sign Up | WishRadar' : route === 'forgot' ? 'Reset Password | WishRadar' : 'Sign In | WishRadar'
        return
      }

      // If user navigates to wishlist?tab=owned or /wishlist#owned, redirect to /library
      if (route === 'wishlist') {
        const urlParams = new URLSearchParams(window.location.search)
        if (urlParams.get('tab') === 'owned' || rawHash === 'owned') {
          setTab('library')
          document.title = 'Library | WishRadar'
          window.history.replaceState({}, '', '/library')
          return
        }
      }

      if (route === 'privacy') {
        setTab('privacy')
        document.title = 'Privacy Policy | WishRadar'
        return
      }
      if (route === 'terms') {
        setTab('terms')
        document.title = 'Terms of Service | WishRadar'
        return
      }
      if (route === 'data-deletion') {
        setTab('data-deletion')
        document.title = 'Data Deletion Instructions | WishRadar'
        return
      }

      const freeTabQuery = new URLSearchParams(window.location.search).get('tab')
      setFreeTab(
        route === 'free' && ['claim', 'coming', 'always'].includes(freeTabQuery)
          ? freeTabQuery
          : 'claim'
      )

      if (route === 'search') {
        const params = new URLSearchParams(window.location.search)
        const q = params.get('q') || ''
        const platform = params.get('platform') || 'All'
        if (q.trim()) {
          setSubmittedSearch(q)
          setSubmittedCategory(platform)
          setTab('search')
          document.title = `Search: ${q} | WishRadar`
          return
        }
      } else {
        setSubmittedSearch('')
      }
      setTab(knownTabs.includes(route) ? route : 'not-found')

      const routeTitles = {
        discover: 'WishRadar | Your Game Intelligence',
        free: 'Free Games | WishRadar',
        deals: 'Game Deals | WishRadar',
        sales: 'Sale Calendar | WishRadar',
        library: 'Library | WishRadar',
        wishlist: 'Wishlist | WishRadar',
        news: 'Gaming News | WishRadar',
        account: 'Account | WishRadar',
        search: 'Search | WishRadar',
        signin: 'Sign In | WishRadar',
        signup: 'Sign Up | WishRadar',
        forgot: 'Reset Password | WishRadar',
        privacy: 'Privacy Policy | WishRadar',
        terms: 'Terms of Service | WishRadar',
        'data-deletion': 'Data Deletion Instructions | WishRadar',
        'not-found': 'Page Not Found | WishRadar',
      }
      document.title = routeTitles[route] || (knownTabs.includes(route) ? 'WishRadar' : 'Page Not Found | WishRadar')
    }
    readRoute()
    window.addEventListener('hashchange', readRoute)
    window.addEventListener('popstate', readRoute)
    return () => {
      window.removeEventListener('hashchange', readRoute)
      window.removeEventListener('popstate', readRoute)
    }
  }, [])

  useEffect(() => {
    setAccountMenuOpen(false)
  }, [tab, freeTab])

  useEffect(() => {
    if (!accountMenuOpen) return undefined

    function handlePointerDown(event) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target)) {
        setAccountMenuOpen(false)
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [accountMenuOpen])

  function navigateTab(nextTab, search = '') {
    setAccountMenuOpen(false)
    if (nextTab === 'free') setFreeTab('claim')
    if (nextTab === 'discover') setSubmittedSearch('')
    const isTabChange = nextTab !== tab
    setTab(nextTab)
    if (isTabChange && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
    const titles = {
      discover: 'WishRadar | Your Game Intelligence',
      free: 'Free Games | WishRadar',
      deals: 'Game Deals | WishRadar',
      sales: 'Sale Calendar | WishRadar',
      library: 'Library | WishRadar',
      wishlist: 'Wishlist | WishRadar',
      news: 'Gaming News | WishRadar',
      account: 'Account | WishRadar',
      search: 'Search | WishRadar',
      signin: 'Sign In | WishRadar',
      signup: 'Sign Up | WishRadar',
      forgot: 'Reset Password | WishRadar',
      privacy: 'Privacy Policy | WishRadar',
      terms: 'Terms of Service | WishRadar',
      'data-deletion': 'Data Deletion Instructions | WishRadar',
    }
    document.title = titles[nextTab] || 'WishRadar'
    window.history.pushState({}, '', nextTab === 'discover' ? '/' : `/${nextTab}${search}`)
  }

  function navigateFreeTab(nextFreeTab) {
    setFreeTab(nextFreeTab)
    setTab('free')
    document.title = 'Free Games | WishRadar'
    window.history.pushState({}, '', nextFreeTab === 'claim' ? '/free' : `/free?tab=${nextFreeTab}`)
  }

  const executeShellSearch = useCallback((queryToUse, categoryToUse = submittedCategory) => {
    const query = (queryToUse !== undefined ? queryToUse : submittedSearch).trim()
    const category = categoryToUse || 'All'
    if (query) {
      setSubmittedSearch(query)
      setSubmittedCategory(category)
      setTab('search')
      document.title = `Search: ${query} | WishRadar`
      window.history.pushState({}, '', `/search?q=${encodeURIComponent(query)}&platform=${encodeURIComponent(category)}`)
      window.dispatchEvent(new CustomEvent('wishradar-shell-search', {
        detail: { query, category },
      }))
    } else {
      navigateTab('discover')
    }
  }, [submittedSearch, submittedCategory])

  async function signOut() {
    clearUserLocalData()
    setOwnedGames([])
    setWishlist([])
    setUserProfile(null)
    if (supabase) {
      await supabase.auth.signOut()
    }
    navigateTab('signin')
  }

  async function handleShellSignOut() {
    setAccountMenuOpen(false)
    await signOut()
  }

  function gameIsSaved(games, title) {
    if (!Array.isArray(games) || !title) return false
    const targetKey = titleKey(title)
    if (!targetKey) return false
    return games.some((game) => game && titleKey(game.title || game.name) === targetKey)
  }

  const saveActions = useCallback((game) => {
    const rawTitle = game?.title || game?.name || ''
    const isOwned = gameIsSaved(ownedGames, rawTitle)
    const isWishlisted = gameIsSaved(wishlist, rawTitle)
    return {
      owned: isOwned,
      wishlisted: isWishlisted,
      onToggleOwned: () => toggleSavedGame('library', game),
      onToggleWishlist: () => {
        if (isOwned) return // Block adding owned game to wishlist
        toggleSavedGame('wishlist', game)
      },
    }
  }, [ownedGames, wishlist, session, setWishlist])

  function syncedSetter(listType, setLocalGames) {
    return (updater) => {
      setLocalGames((currentGames) => {
        let nextGames =
          typeof updater === 'function' ? updater(currentGames) : updater

        // If setting wishlist, filter out any games already in ownedGames
        if (listType === 'wishlist') {
          const ownedKeys = new Set(ownedGames.map((g) => titleKey(g?.title || g?.name)))
          nextGames = nextGames.filter((g) => !ownedKeys.has(titleKey(g?.title || g?.name)))
        }

        try {
          window.localStorage.setItem(
            'wishradar_saved_games_owner',
            session?.user?.id || 'guest'
          )
        } catch {
          // Keep the list usable even when browser storage is unavailable.
        }

        if (session && supabase) {
          queueMicrotask(async () => {
            const currentKeys = new Set(
              currentGames.map((game) => titleKey(game.title))
            )
            const nextKeys = new Set(
              nextGames.map((game) => titleKey(game.title))
            )
            const removedKeys = [...currentKeys].filter((key) => !nextKeys.has(key))

            try {
              if (nextGames.length > 0) {
                const rows = nextGames.map((game) =>
                  toDatabaseRow(game, listType, session.user.id)
                )
                const { error } = await supabase
                  .from('saved_games')
                  .upsert(rows, { onConflict: 'user_id,list_type,title_key' })
                if (error) throw error
              }

              for (const removedKey of removedKeys) {
                const { error } = await supabase
                  .from('saved_games')
                  .delete()
                  .eq('user_id', session.user.id)
                  .eq('list_type', listType)
                  .eq('title_key', removedKey)
                if (error) throw error
              }
            } catch (error) {
              console.error('Could not sync saved games:', error.message)
              setSyncError(true)
            }
          })
        }

        return nextGames
      })
    }
  }

  async function toggleSavedGame(listType, game) {
    if (!game) return
    const targetTitle = game.title || game.name || ''
    const targetKey = titleKey(targetTitle)
    if (!targetKey) return

    if (listType === 'wishlist') {
      // 1. If game is already owned, block adding to wishlist
      const isAlreadyOwned = ownedGames.some(
        (saved) => titleKey(saved.title || saved.name) === targetKey
      )
      if (isAlreadyOwned) {
        showToast(`"${targetTitle}" is already in your Library.`)
        return
      }

      const alreadyWishlisted = wishlist.some(
        (saved) => titleKey(saved.title || saved.name) === targetKey
      )
      const nextWishlist = alreadyWishlisted
        ? wishlist.filter((saved) => titleKey(saved.title || saved.name) !== targetKey)
        : [...wishlist, { ...game, title: targetTitle, addedAt: game.addedAt || Date.now() }]

      setWishlist(nextWishlist)

      if (session && supabase) {
        try {
          if (alreadyWishlisted) {
            const { error } = await supabase
              .from('saved_games')
              .delete()
              .eq('user_id', session.user.id)
              .eq('list_type', 'wishlist')
              .eq('title_key', targetKey)
            if (error) throw error
          } else {
            const { error } = await supabase
              .from('saved_games')
              .upsert([toDatabaseRow({ ...game, title: targetTitle }, 'wishlist', session.user.id)], {
                onConflict: 'user_id,list_type,title_key',
              })
            if (error) throw error
          }
        } catch (error) {
          console.error('Could not update wishlist in Supabase:', error.message)
          setSyncError(true)
        }
      }
      return
    }

    if (listType === 'library') {
      const alreadyOwned = ownedGames.some(
        (saved) => titleKey(saved.title || saved.name) === targetKey
      )

      if (alreadyOwned) {
        // Toggle OFF: remove from library. Does NOT re-add to wishlist.
        const nextLibrary = ownedGames.filter(
          (saved) => titleKey(saved.title || saved.name) !== targetKey
        )
        setOwnedGames(nextLibrary)

        if (session && supabase) {
          try {
            const { error } = await supabase
              .from('saved_games')
              .delete()
              .eq('user_id', session.user.id)
              .eq('list_type', 'library')
              .eq('title_key', targetKey)
            if (error) throw error
          } catch (error) {
            console.error('Could not remove library game in Supabase:', error.message)
            setSyncError(true)
          }
        }
        return
      }

      // Toggle ON: add to library. MUST remove from wishlist if present!
      const matchingWishlistGame = wishlist.find(
        (saved) => titleKey(saved.title || saved.name) === targetKey
      )
      const wasInWishlist = Boolean(matchingWishlistGame)

      const nextLibrary = [
        ...ownedGames,
        { ...game, title: targetTitle, addedAt: game.addedAt || Date.now() },
      ]
      const nextWishlist = wasInWishlist
        ? wishlist.filter((saved) => titleKey(saved.title || saved.name) !== targetKey)
        : wishlist

      setOwnedGames(nextLibrary)
      if (wasInWishlist) {
        setWishlist(nextWishlist)
      }

      // Show toast if moved from wishlist
      if (wasInWishlist) {
        showToast(`Moved "${targetTitle}" to Library`, () => {
          // UNDO ACTION: restore wishlist, remove from library
          setOwnedGames((current) =>
            current.filter((g) => titleKey(g.title || g.name) !== targetKey)
          )
          setWishlist((current) => [...current, matchingWishlistGame])

          if (session && supabase) {
            queueMicrotask(async () => {
              try {
                await supabase
                  .from('saved_games')
                  .delete()
                  .eq('user_id', session.user.id)
                  .eq('list_type', 'library')
                  .eq('title_key', targetKey)

                await supabase
                  .from('saved_games')
                  .upsert([toDatabaseRow(matchingWishlistGame, 'wishlist', session.user.id)], {
                    onConflict: 'user_id,list_type,title_key',
                  })
              } catch (err) {
                console.error('Could not undo wishlist move in Supabase:', err.message)
                setSyncError(true)
              }
            })
          }
        })
      }

      if (session && supabase) {
        try {
          // Upsert to library
          const { error: libErr } = await supabase
            .from('saved_games')
            .upsert([toDatabaseRow({ ...game, title: targetTitle }, 'library', session.user.id)], {
              onConflict: 'user_id,list_type,title_key',
            })
          if (libErr) throw libErr

          // If was in wishlist, delete from wishlist in Supabase
          if (wasInWishlist) {
            const { error: wishErr } = await supabase
              .from('saved_games')
              .delete()
              .eq('user_id', session.user.id)
              .eq('list_type', 'wishlist')
              .eq('title_key', targetKey)
            if (wishErr) throw wishErr
          }
        } catch (error) {
          console.error('Could not update library in Supabase:', error.message)
          setSyncError(true)
        }
      }
    }
  }

  return (
    <div className={`app-shell ${isAuthOrLanding ? 'app-shell--clean' : ''}`}>
      {!isAuthOrLanding && (
        <header className="app-header" id="top">
          <div className="header-inner">
            <div className="header-top">
              <a
                className="brand"
                href="/"
                onClick={(event) => {
                  event.preventDefault()
                  navigateTab('discover')
                }}
                aria-label="WishRadar home"
              >
                <BrandLogo variant="navbar" />
              </a>
              <HeaderSearch
                submittedQuery={submittedSearch}
                submittedCategory={submittedCategory}
                onSearchSubmit={executeShellSearch}
                onSelectGame={handleOpenGameDetail}
                freeGames={availableFreeGames}
                wishlist={wishlist}
                library={ownedGames}
              />
              <div className="shell-actions">
                <LibraryHeaderButton
                  isActive={tab === 'library'}
                  count={ownedGames.length}
                  onClick={() => navigateTab('library')}
                />
                <SaleHeaderButton isActive={tab === 'sales'} onClick={() => navigateTab('sales')} />
                {session ? (
                  <div className="shell-account-menu" ref={accountMenuRef}>
                    <button
                      type="button"
                      className="shell-avatar-button"
                      aria-label="Open account menu"
                      aria-haspopup="menu"
                      aria-expanded={accountMenuOpen}
                      aria-controls="account-navigation-menu"
                      onClick={() => setAccountMenuOpen((open) => !open)}
                    >
                      <Avatar
                        avatarId={userProfile?.avatarId || DEFAULT_AVATAR_ID}
                        size={32}
                        className="shell-avatar-img"
                      />
                      <span className="shell-avatar-name">
                        {userProfile?.displayName || getDefaultDisplayName(session.user)}
                      </span>
                      <span className="shell-avatar-caret" aria-hidden="true">▾</span>
                    </button>
                    {accountMenuOpen && (
                      <div className="shell-account-dropdown" id="account-navigation-menu" role="menu">
                        <div className="shell-account-dropdown__header">
                          <Avatar
                            avatarId={userProfile?.avatarId || DEFAULT_AVATAR_ID}
                            size={34}
                          />
                          <div className="shell-account-dropdown__info">
                            <strong>{userProfile?.displayName || getDefaultDisplayName(session.user)}</strong>
                            <span title={session.user.email || undefined}>{session.user.email}</span>
                          </div>
                        </div>
                        <span className="shell-account-dropdown__divider" role="separator" />
                        <button type="button" role="menuitem" onClick={() => navigateTab('account')}>Profile &amp; Account</button>
                        <span className="shell-account-dropdown__divider" role="separator" />
                        <button type="button" role="menuitem" className="shell-account-dropdown__signout" onClick={handleShellSignOut}>Sign out</button>
                      </div>
                    )}
                  </div>
                ) : (
                  <button type="button" className="wr-cta shell-sign-in" onClick={() => navigateTab('signin')}>
                    Sign in
                  </button>
                )}
              </div>
            </div>

          </div>
        </header>
      )}

      {syncError && (
        <div className="sync-error-banner" role="status">
          <span>Couldn&apos;t sync to your account. Your changes are saved on this device.</span>
          <button
            type="button"
            className="lr-button lr-button--ghost sync-error-banner__btn"
            onClick={() => setSyncError(false)}
            aria-label="Dismiss sync warning"
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="main-content">
        <ErrorBoundary key={tab}>
          <div key={tab} className="lr-page-enter">
            <Suspense fallback={<RouteFallback />}>
            {tab === 'free' && (
              <FreeNow
                library={ownedGames}
                getGameActions={saveActions}
                onAvailabilityChange={setAvailableFreeGames}
                activeTab={freeTab}
                onTabChange={navigateFreeTab}
                onGameOpen={handleOpenGameDetail}
                session={session}
                onNavigate={navigateTab}
              />
            )}
            {tab === 'discover' && !session && (
              <LandingPage
                onSignIn={() => navigateTab('signin')}
                onSignUp={() => navigateTab('signup')}
                onExplore={() => navigateTab('free')}
              />
            )}
            {((tab === 'discover' && session) || tab === 'search') && (
              <Discover
                library={ownedGames}
                wishlist={wishlist}
                session={session}
                getGameActions={saveActions}
                onNavigate={navigateTab}
                isSearchPage={tab === 'search'}
                searchQuery={submittedSearch}
                searchCategory={submittedCategory}
                onSearchChange={(q, cat) => {
                  setSubmittedSearch(q)
                  if (cat) setSubmittedCategory(cat)
                }}
                onOpenGameDetail={handleOpenGameDetail}
              />
            )}
            {tab === 'deals' && (
              <Deals
                getGameActions={saveActions}
                onNavigate={navigateTab}
                onOpenGameDetail={handleOpenGameDetail}
              />
            )}
            {tab === 'sales' && (
              <SalesPage onNavigate={navigateTab} />
            )}
            {tab === 'library' && (
              <Library
                games={ownedGames}
                syncing={syncingLists}
                onAdd={(game) => toggleSavedGame('library', game)}
                onRemove={(title) => toggleSavedGame('library', { title })}
                onNavigate={navigateTab}
                onOpenGameDetail={handleOpenGameDetail}
              />
            )}
            {tab === 'wishlist' && (
              <Wishlist
                games={wishlist}
                syncing={syncingLists}
                setGames={syncedSetter('wishlist', setWishlist)}
                ownedGames={ownedGames}
                freeGames={availableFreeGames}
                session={session}
                onNavigate={navigateTab}
                onOpenGameDetail={handleOpenGameDetail}
              />
            )}
            {tab === 'news' && <News />}
            {tab === 'account' && session && (
              <Account
                session={session}
                onSignOut={signOut}
                libraryCount={ownedGames.length}
                wishlistCount={wishlist.length}
                onNavigate={navigateTab}
                onProfileUpdated={(updated) => setUserProfile(updated)}
                onShowToast={showToast}
              />
            )}
            {(tab === 'signin' || tab === 'signup' || tab === 'forgot' || (tab === 'account' && !session)) && (
              <AuthPage
                initialMode={tab === 'account' ? 'signin' : tab}
                onAuthSuccess={(newSession) => {
                  setSession(newSession)
                  navigateTab('discover')
                }}
                onBackToLanding={() => navigateTab('discover')}
                onNavigate={navigateTab}
              />
            )}
            {tab === 'privacy' && <PrivacyPolicy onNavigate={navigateTab} />}
            {tab === 'terms' && <TermsOfService onNavigate={navigateTab} />}
            {tab === 'data-deletion' && <DataDeletion onNavigate={navigateTab} />}
            {tab === 'not-found' && (
              <section className="not-found-redesign" role="alert">
                <div className="lr-art-fallback" aria-hidden="true">404</div>
                <span className="lr-section-heading__kicker">RADAR LOST THE SIGNAL</span>
                <h1>Page <strong>Not Found</strong></h1>
                <p>That WishRadar page does not exist or the link may be outdated.</p>
                <button type="button" className="lr-button" onClick={() => navigateTab('discover')}>
                  Back to Home
                </button>
              </section>
            )}
            </Suspense>
          </div>
        </ErrorBoundary>
      </main>

      {tab !== 'not-found' && !(tab === 'account' && !session) && tab !== 'signin' && tab !== 'signup' && tab !== 'forgot' && (
        <Footer onNavigate={navigateTab} onNavigateFreeTab={navigateFreeTab} />
      )}

      {tab !== 'not-found' && !(tab === 'account' && !session) && tab !== 'signin' && tab !== 'signup' && tab !== 'forgot' && (!(!session && tab === 'discover')) && <nav className="bottom-nav" aria-label="Main navigation">
        {TABS.map((t) => {
          const NavIcon = TAB_ICON_COMPONENTS[t.id] || CompassIcon
          const isActive = activeNavTab === t.id
          return (
            <button
              key={t.id}
              onClick={() => navigateTab(t.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`nav-item ${isActive ? 'is-active' : ''}`}
            >
              <NavIcon
                className="nav-icon"
                size={22}
                strokeWidth={isActive ? 2 : 1.75}
              />
              <span className="nav-label">{t.label}</span>
            </button>
          )
        })}
      </nav>}

      {selectedGameForModal && (
        <Suspense fallback={null}>
          <GameDetailModal
            game={selectedGameForModal}
            onClose={handleCloseGameDetail}
            triggerRef={gameModalTriggerRef}
            getGameActions={saveActions}
            sources={modalSources}
          />
        </Suspense>
      )}

      {/* Floating Undo / Information Toast */}
      {appToast && (
        <div className="app-toast" role="status" aria-live="polite">
          <span>{appToast.message}</span>
          {typeof appToast.onUndo === 'function' && (
            <button
              type="button"
              className="app-toast__undo-btn"
              onClick={() => {
                appToast.onUndo()
                closeToast()
              }}
            >
              Undo
            </button>
          )}
          <button
            type="button"
            className="app-toast__close-btn"
            onClick={closeToast}
            aria-label="Close notification"
          >
            &times;
          </button>
        </div>
      )}
      <SwUpdateBanner />
      <InstallAppBanner />
    </div>
  )
}
