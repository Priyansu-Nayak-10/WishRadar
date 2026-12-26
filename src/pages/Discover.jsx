import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import '../styles/discoverPage.css'
import '../styles/searchResults.css'
import { searchGamesMulti } from '../lib/discoverApi'
import { loadSnapshot } from '../lib/snapshots'
import { fetchNewsSnapshot, readNewsCache, writeNewsCache } from '../lib/newsHelpers'
import { useDelayedLoading } from '../hooks/useDelayedLoading'
import TopDeals from '../components/TopDeals'
import PopularGamesSection from '../components/PopularGamesSection'
import ComingSoonSection from '../components/ComingSoonSection'
import SaleBanner from '../components/SaleBanner'
import SearchResultsView from '../components/SearchResultsView'
import HomeFeatureGrid from '../components/discover/HomeFeatureGrid'
import HomeNewsSection from '../components/discover/HomeNewsSection'
import { useDeals } from '../lib/dealsData'
import { isMobile, mergeFreeSources } from '../lib/freeGames'
import { wishRadarArt } from '../assets/art'

// HeroErrorBoundary extracted to src/components/HeroErrorBoundary.jsx
// HomeFeatureGrid and HomeNewsSection extracted to src/components/discover/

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
  const showNewsSkeleton = useDelayedLoading(newsLoading, (news?.length || 0) > 0, 150)

  const newsPanelRef = useRef(null)
  const [newsPanelHeight, setNewsPanelHeight] = useState(null)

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
      <HomeFeatureGrid
        deals={deals}
        dealsLoading={dealsLoading}
        dealsError={dealsError}
        freeGames={freeGames}
        featuredFreeGames={featuredFreeGames}
        freeGamesLoading={freeGamesLoading}
        freeGamesError={freeGamesError}
        onRetryFreeGames={onRetryFreeGames}
        upcomingGames={upcomingGames}
        onNavigate={onNavigate}
        getGameActions={getGameActions}
      />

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

      <HomeNewsSection
        news={news}
        showNewsSkeleton={showNewsSkeleton}
        newsError={newsError}
        onRetryNews={onRetryNews}
        onNavigate={onNavigate}
        newsPanelRef={newsPanelRef}
      />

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
