import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import '../styles/wishlistPage.css'
import { supabase } from '../lib/supabase'
import FullBleedCard from '../components/cards/FullBleedCard'
import TimeLeft from '../components/TimeLeft'
import SafeImage from '../components/SafeImage'
import { SkeletonBlock } from '../components/Skeleton'
import CustomSelect from '../components/CustomSelect'
import Pagination from '../components/Pagination'
import { COLLECTION_PAGE_SIZE, paginateList } from '../lib/listPagination'
import { buildCardImageCandidates } from '../lib/cardImages'
import { mapSavedGameToModalInput } from '../lib/modalInputs'
import {
  BellIcon,
  TrashIcon,
  ExternalLinkIcon,
  CheckIcon,
  FlameIcon,
  StarIcon,
  StoreIcon,
} from '../components/icons'
import {
  titleKey,
  isConsoleGame,
  normalizeFreeTitle,
  evaluateWishlistDeal,
} from '../lib/wishlistAlerts'
import {
  formatDealExpiry,
  formatDealPrice,
  formatStoreName,
  matchDealForGame,
  useDeals,
} from '../lib/dealsData'
import { formatIndiaStorePrice, getIndiaStoreMeta } from '../lib/indiaStores'
import { fetchWithTimeout, loadSnapshot } from '../lib/snapshots'
import { useNow } from '../lib/nowStore'
import { formatWorthInr, mergeFreeSources } from '../lib/freeGames'
import {
  buildNeededWishlistPriceItems,
  fetchWishlistPricesInBatches,
  isWishlistPriceChecked,
} from '../lib/wishlistPrices'

const WISHLIST_SORT_OPTIONS = [
  { value: 'best', label: 'Best deals first' },
  { value: 'recent', label: 'Recently added' },
  { value: 'alpha', label: 'A-Z' },
]

const WISHLIST_SENSITIVITY_OPTIONS = [
  { value: 'any', label: 'Any sale 25%+' },
  { value: 'good', label: 'Good deals' },
  { value: 'great', label: 'Only great deals' },
]

const ITAD_CACHE_KEY = 'wishradar_wishlist_itad_v1'

const POPULAR_STARTER_GAMES = [
  {
    title: 'Cyberpunk 2077',
    image: 'https://cdn.cloudflare.steamstatic.com/steam/apps/1091500/header.jpg',
    platform: 'PC / Steam',
    genre: 'RPG / Open World',
  },
  {
    title: 'The Witcher 3: Wild Hunt',
    image: 'https://cdn.cloudflare.steamstatic.com/steam/apps/292030/header.jpg',
    platform: 'PC / Steam',
    genre: 'RPG / Action',
  },
  {
    title: 'Grand Theft Auto V',
    image: 'https://cdn.cloudflare.steamstatic.com/steam/apps/271590/header.jpg',
    platform: 'PC / Steam',
    genre: 'Action / Adventure',
  },
  {
    title: 'Elden Ring',
    image: 'https://cdn.cloudflare.steamstatic.com/steam/apps/1245620/header.jpg',
    platform: 'PC / Steam',
    genre: 'Action RPG',
  },
]

function formatCountdown(endDate, now) {
  if (!endDate || endDate === 'N/A') return 'Limited Time'
  const cleanDate = endDate.includes('T') ? endDate : endDate.replace(' ', 'T') + 'Z'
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

function readLocalItadCache() {
  try {
    const raw = localStorage.getItem(ITAD_CACHE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeLocalItadCache(cache) {
  try {
    localStorage.setItem(ITAD_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // Ignore storage quota issues
  }
}

function getConsoleLinks(title, platform = '') {
  const q = encodeURIComponent(title)
  const p = String(platform || '').toLowerCase()
  const links = []
  if (p.includes('playstation') || p.includes('ps')) {
    links.push({ label: 'PS Store', url: `https://store.playstation.com/en-in/search/${q}` })
  }
  if (p.includes('xbox')) {
    links.push({ label: 'Xbox', url: `https://www.xbox.com/en-IN/search?q=${q}` })
  }
  if (p.includes('nintendo') || p.includes('switch')) {
    links.push({ label: 'Nintendo', url: `https://www.nintendo.com/search/#q=${q}` })
  }
  if (links.length === 0) {
    links.push({ label: 'PS Store', url: `https://store.playstation.com/en-in/search/${q}` })
    links.push({ label: 'Xbox', url: `https://www.xbox.com/en-IN/search?q=${q}` })
  }
  return links
}

function resolveCardState(game, deal, freeGame) {
  const isConsole = isConsoleGame(game?.platform)
  const isDealFree = Boolean(deal && (Number(deal.cut) >= 100 || Number(deal.price) === 0))
  const isFree = Boolean(!isConsole && (freeGame || isDealFree))
  const isOnSale = Boolean(!isConsole && !isFree && deal && Number(deal.cut) > 0)
  if (isConsole) return 'console'
  if (isFree) return 'free'
  if (isOnSale) return 'sale'
  return 'not_on_sale'
}

// ─── Wishlist Card Component ─────────────────────────────────────────────────
function WishlistCard({
  game,
  deal,
  freeGame,
  cardState,
  priceLoading,
  priceChecked = true,
  alertSensitivity,
  now,
  onRemove,
  onUpdate,
  onOpenGameDetail,
}) {
  const isAlertsOn = game.notify !== false
  const isOnSale = cardState === 'sale'

  const historyLow = deal?.historyLow != null ? Number(deal.historyLow) : null
  const goodEval = isOnSale
    ? evaluateWishlistDeal(
        { salePrice: deal.price, savings: deal.cut, lowestPrice: historyLow },
        'good',
        historyLow
      )
    : { fires: false }
  const userEval = isOnSale
    ? evaluateWishlistDeal(
        { salePrice: deal.price, savings: deal.cut, lowestPrice: historyLow },
        alertSensitivity,
        historyLow
      )
    : { fires: false }

  const storeLabel = deal
    ? formatStoreName(deal.store || deal.shop?.name || 'PC Store')
    : cardState === 'free'
      ? freeGame?.store ||
        (typeof freeGame?.platforms === 'string' ? freeGame.platforms.replace('PC, ', '') : 'Epic')
      : game.platform || 'PC'

  const claimUrl =
    freeGame?.open_giveaway_url ||
    freeGame?.url ||
    freeGame?.gamerpower_url ||
    deal?.directUrl ||
    deal?.url ||
    null

  const dealUrl = deal?.directUrl || deal?.url || null
  const expiryLabel = deal?.expiry ? formatDealExpiry(deal.expiry, now) : null
  const freeWorthInr = freeGame?.worthInr > 0 ? formatWorthInr(freeGame.worthInr) : ''
  const primaryImage = game.image || deal?.image || freeGame?.image || freeGame?.thumbnail || null
  const resolvedSteamAppId = game.steamAppId || deal?.steamAppId || null

  const candidates = useMemo(
    () => buildCardImageCandidates({ steamAppId: resolvedSteamAppId, image: primaryImage }),
    [resolvedSteamAppId, primaryImage]
  )
  const isMutedArt = cardState === 'not_on_sale' || cardState === 'console'

  const topLeftSlot = (
    <>
      {cardState === 'free' && (
        <span className="wr-badge wr-badge--free">FREE</span>
      )}
      {cardState === 'sale' && (() => {
        const isSaleApprox = Boolean(
          deal?.isApproximate ??
            getIndiaStoreMeta(deal?.storeId ?? deal?.shop?.id, deal?.store ?? deal?.shop?.name).isApproximate
        )
        return (
          <>
            {!isSaleApprox && (
              <span className="wr-badge wr-badge--discount">-{Math.round(Number(deal.cut))}%</span>
            )}
            {(goodEval.fires || (userEval.fires && userEval.isNearLow)) && (
              <span
                className="wr-badge wr-badge--record"
                title={deal.isLowestEver ? 'All-time low' : 'Near low'}
                aria-label={deal.isLowestEver ? 'All-time low' : 'Near low'}
              >
                <FlameIcon gradient={false} size={11} aria-hidden="true" />
                <span>{deal.isLowestEver ? 'LOWEST' : 'NEAR LOW'}</span>
              </span>
            )}
          </>
        )
      })()}
      {cardState === 'console' && <span className="wr-badge wr-badge--neutral">CONSOLE</span>}
      {cardState === 'not_on_sale' && (
        <span className="wr-badge wr-badge--neutral">
          {priceLoading ? 'CHECKING' : 'NO DEAL'}
        </span>
      )}
    </>
  )

  const topRightSlot = (
    <>
      <button
        type="button"
        className={`wr-icon-btn wr-icon-btn--sm wr-icon-btn--round wr-icon-btn--alert ${isAlertsOn ? 'is-on' : ''}`}
        onClick={() => onUpdate(game.title, { notify: !isAlertsOn })}
        aria-label={isAlertsOn ? 'Turn off price alerts' : 'Turn on price alerts'}
        aria-pressed={isAlertsOn}
        title={isAlertsOn ? 'Price alerts ON' : 'Price alerts OFF'}
      >
        <BellIcon active={isAlertsOn} size={15} />
      </button>
      <button
        type="button"
        className="wr-icon-btn wr-icon-btn--sm wr-icon-btn--round wr-icon-btn--danger"
        onClick={() => onRemove(game.title)}
        aria-label={`Remove ${game.title} from wishlist`}
        title="Remove from wishlist"
      >
        <TrashIcon size={15} />
      </button>
    </>
  )

  return (
    <FullBleedCard
      title={game.title || 'Game'}
      imageCandidates={candidates}
      imageResetKey={`${game.title}|${resolvedSteamAppId || ''}|${primaryImage || ''}`}
      topLeft={topLeftSlot}
      topRight={topRightSlot}
      topRightCount={2}
      className={`wl-fullbleed-card ${isMutedArt ? 'wl-fullbleed-card--muted' : ''}`.trim()}
    >
      <h3 className="wr-title wl-fullbleed__title" title={game.title}>
        <button
          type="button"
          className="wr-card-open-btn"
          onClick={(e) =>
            onOpenGameDetail?.(
              mapSavedGameToModalInput(game, {
                deal,
                steamAppId: resolvedSteamAppId,
                image: primaryImage,
                source: 'wishlist',
              }),
              e.currentTarget
            )
          }
          aria-label={`View details for ${game.title}`}
        >
          {game.title}
        </button>
      </h3>

      <div className="wl-fullbleed__meta">
        {cardState === 'console' ? (
          String(storeLabel)
            .split(/\s*[,/|]+\s*/)
            .filter(Boolean)
            .slice(0, 2)
            .map((plat) => (
              <span key={plat} className="wr-store-chip">
                {plat}
              </span>
            ))
        ) : (
          <span className="wr-store-chip">
            <StoreIcon store={storeLabel} size={13} />
            <span>{storeLabel}</span>
          </span>
        )}

        {expiryLabel && cardState === 'sale' && (
          <TimeLeft endDate={deal.expiry} label={expiryLabel} now={now} variant="chip" />
        )}

        {cardState === 'free' && (freeGame?.end_date || freeGame?.endDate) && (
          <TimeLeft
            endDate={freeGame.end_date || freeGame.endDate}
            label={formatCountdown(freeGame.end_date || freeGame.endDate, now)}
            now={now}
            variant="chip"
          />
        )}
      </div>

      {cardState === 'free' && (
        <>
          <div className="wl-fullbleed__price">
            <strong className="wr-price-sale">Free</strong>
            {freeWorthInr && <del className="wr-price-old">{freeWorthInr}</del>}
          </div>
          {claimUrl && (
            <div className="wl-fullbleed__actions">
              <a
                href={claimUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="wr-cta"
                aria-label={`Claim ${game.title} for free (opens in new tab)`}
              >
                Claim free
                <span className="sr-only"> (opens in new tab)</span>
              </a>
              <a
                href={claimUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="wr-icon-btn"
                aria-label={`Open ${game.title} giveaway in new tab`}
              >
                <ExternalLinkIcon size={15} />
              </a>
            </div>
          )}
        </>
      )}

      {cardState === 'sale' && (() => {
        const isApprox = Boolean(
          deal?.isApproximate ??
            getIndiaStoreMeta(deal?.storeId ?? deal?.shop?.id, deal?.store ?? deal?.shop?.name).isApproximate
        )
        return (
          <>
            <div className="wl-fullbleed__price">
              <strong className="wr-price-sale">
                {formatIndiaStorePrice(formatDealPrice(deal.price), isApprox)}
              </strong>
              {!isApprox && Number(deal.regular) > Number(deal.price) && (
                <del className="wr-price-old">{formatDealPrice(deal.regular)}</del>
              )}
            </div>
            {dealUrl && (
              <div className="wl-fullbleed__actions">
                <a
                  href={dealUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="wr-cta"
                  aria-label={`Get deal for ${game.title} (opens in new tab)`}
                >
                  Get deal
                  <span className="sr-only"> (opens in new tab)</span>
                </a>
                <a
                  href={dealUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="wr-icon-btn"
                  aria-label={`Open ${game.title} deal in new tab`}
                >
                  <ExternalLinkIcon size={15} />
                </a>
              </div>
            )}
          </>
        )
      })()}

      {cardState === 'not_on_sale' && (
        <>
          <div className="wl-fullbleed__price">
            {priceLoading ? (
              <SkeletonBlock height="18px" width="75%" radius="6px" />
            ) : priceChecked ? (
              <span className="wl-fullbleed__status">No active deal</span>
            ) : (
              <span className="wl-fullbleed__status">Price check unavailable</span>
            )}
          </div>
          <div className="wl-fullbleed__alert-status" role="status">
            <BellIcon active={isAlertsOn} size={13} aria-hidden="true" />
            <span>{isAlertsOn ? 'Alert active' : 'Waiting for deal'}</span>
          </div>
        </>
      )}

      {cardState === 'console' && (
        <>
          <div className="wl-fullbleed__price">
            <span className="wl-fullbleed__status">Console store only</span>
          </div>
          <div className="wl-fullbleed__actions">
            {getConsoleLinks(game.title, game.platform).slice(0, 1).map((lnk) => (
              <a
                key={lnk.label}
                href={lnk.url}
                target="_blank"
                rel="noopener noreferrer"
                className="wr-cta wr-cta--secondary"
              >
                {lnk.label} <ExternalLinkIcon size={14} aria-hidden="true" />
              </a>
            ))}
          </div>
        </>
      )}
    </FullBleedCard>
  )
}

const WL_SKELETON_BOTTOM = (
  <>
    <div className="wl-skel-title lr-skeleton" />
    <div className="wl-skel-meta lr-skeleton" />
    <div className="wl-skel-price lr-skeleton" />
    <div className="wl-skel-cta lr-skeleton" />
  </>
)

function WishlistSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Syncing your wishlist">
      <div className="wl-sec" aria-hidden="true">
        <SkeletonBlock width="140px" height="24px" radius="8px" />
        <SkeletonBlock width="28px" height="24px" radius="999px" />
      </div>
      <div className="wl-grid" aria-hidden="true" style={{ marginTop: 22 }}>
        {Array.from({ length: 5 }, (_, idx) => (
          <FullBleedCard
            key={`wl-skel-${idx}`}
            loading
            className="wl-fullbleed-card"
            skeletonBottom={WL_SKELETON_BOTTOM}
          />
        ))}
      </div>
    </div>
  )
}

// ─── Main Wishlist Component ─────────────────────────────────────────────────
export default function Wishlist({
  games = [],
  setGames,
  syncing = false,
  ownedGames = [],
  freeGames = [],
  session,
  onNavigate,
  onOpenGameDetail,
}) {
  const [telegramConnected, setTelegramConnected] = useState(false)
  const [epicCurrent, setEpicCurrent] = useState([])
  const [gpFree, setGpFree] = useState([])
  const [livePrices, setLivePrices] = useState(() => readLocalItadCache())
  const [pricesLoading, setPricesLoading] = useState(false)
  const [liveUnavailable, setLiveUnavailable] = useState(false)
  const now = useNow()

  const { deals: itadDeals, free: itadFree } = useDeals()

  const [sortBy, setSortBy] = useState('best')
  const [salePage, setSalePage] = useState(1)
  const [waitingPage, setWaitingPage] = useState(1)
  const [alertSensitivity, setAlertSensitivity] = useState(() => {
    try {
      return localStorage.getItem('wishradar_alert_sensitivity') || 'good'
    } catch {
      return 'good'
    }
  })

  // Load free game snapshots for free-giveaway priority
  useEffect(() => {
    let cancelled = false
    Promise.allSettled([
      loadSnapshot('epic-free-games'),
      loadSnapshot('gamerpower-free-games'),
    ]).then(([epicRes, gpRes]) => {
      if (cancelled) return
      if (epicRes.status === 'fulfilled' && Array.isArray(epicRes.value?.current)) {
        setEpicCurrent(epicRes.value.current)
      }
      if (gpRes.status === 'fulfilled' && Array.isArray(gpRes.value?.games)) {
        setGpFree(gpRes.value.games)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  const sessionId = session?.user?.id || ''
  const [prevSessionId, setPrevSessionId] = useState(sessionId)
  if (prevSessionId !== sessionId) {
    setPrevSessionId(sessionId)
    if (!sessionId) {
      setTelegramConnected(false)
    }
  }

  // Telegram status & user notification settings from Supabase
  useEffect(() => {
    if (!session || !supabase) {
      return undefined
    }
    let cancelled = false

    supabase
      .from('telegram_connections')
      .select('user_id, active')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setTelegramConnected(Boolean(data && data.active !== false))
      })
      .catch(() => {
        if (!cancelled) setTelegramConnected(false)
      })

    supabase
      .from('notification_settings')
      .select('alert_sensitivity')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data?.alert_sensitivity) {
          setAlertSensitivity(data.alert_sensitivity)
          try {
            localStorage.setItem('wishradar_alert_sensitivity', data.alert_sensitivity)
          } catch {}
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [session])

  function handleSensitivityChange(nextSensitivity) {
    setAlertSensitivity(nextSensitivity)
    try {
      localStorage.setItem('wishradar_alert_sensitivity', nextSensitivity)
    } catch {}

    if (session && supabase) {
      supabase
        .from('notification_settings')
        .upsert(
          {
            user_id: session.user.id,
            alert_sensitivity: nextSensitivity,
          },
          { onConflict: 'user_id' }
        )
        .then(({ error }) => {
          if (error) console.error('Could not save alert sensitivity:', error.message)
        })
    }
  }

  const combinedFreeGames = useMemo(() => {
    return mergeFreeSources({
      epicItems: epicCurrent,
      gamerPowerItems: [...(Array.isArray(freeGames) ? freeGames : []), ...gpFree],
      itadFreeItems: itadFree,
      now,
    })
  }, [epicCurrent, freeGames, gpFree, itadFree, now])

  const freeByTitle = useMemo(() => {
    const match = new Map()
    combinedFreeGames.forEach((game) => {
      const keyFull = titleKey(game.title)
      const keyClean = titleKey(normalizeFreeTitle(game.title))
      if (!match.has(keyFull)) match.set(keyFull, game)
      if (keyClean && !match.has(keyClean)) match.set(keyClean, game)
    })
    return match
  }, [combinedFreeGames])

  const findFreeGame = useCallback(
    (title) => {
      if (!title) return null
      const key = titleKey(title)
      if (freeByTitle.has(key)) return freeByTitle.get(key)
      const cleanKey = titleKey(normalizeFreeTitle(title))
      if (freeByTitle.has(cleanKey)) return freeByTitle.get(cleanKey)
      return null
    },
    [freeByTitle]
  )

  const gamesRef = useRef(games)
  useEffect(() => {
    gamesRef.current = games
  }, [games])

  const pcGameSignature = useMemo(
    () =>
      (Array.isArray(games) ? games : [])
        .filter((g) => g?.title && !isConsoleGame(g.platform))
        .map((g) => titleKey(g.title))
        .filter(Boolean)
        .sort()
        .join('|'),
    [games]
  )

  // Lazy sequential batched ITAD lookup via serverless /api/itad-prices (25 per batch)
  useEffect(() => {
    let cancelled = false
    const nowMs = Date.now()
    const cache = readLocalItadCache()
    const needed = buildNeededWishlistPriceItems(gamesRef.current, cache, nowMs)

    if (needed.length === 0) return undefined

    const controller = new AbortController()
    async function fetchAllBatches() {
      setPricesLoading(true)
      const result = await fetchWishlistPricesInBatches({
        needed,
        initialCache: cache,
        fetchImpl: fetchWithTimeout,
        signal: controller.signal,
        onBatchComplete: (updatedCache) => {
          if (!cancelled) {
            writeLocalItadCache(updatedCache)
            setLivePrices(updatedCache)
          }
        },
      })

      if (!cancelled && !result.aborted) {
        setLiveUnavailable(Boolean(result.error || result.rateLimited))
        setPricesLoading(false)
      }
    }

    fetchAllBatches()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [pcGameSignature])

  const getDealForGame = useCallback(
    (game) => {
      if (!game?.title || isConsoleGame(game.platform)) return null
      const key = titleKey(game.title)
      const cached = livePrices[key]
      if (cached?.deal) return cached.deal

      const snapMatch = matchDealForGame(game, itadDeals)
      if (snapMatch) {
        return {
          itadId: snapMatch.itadId,
          store: snapMatch.shop?.name || '',
          storeId: snapMatch.shop?.id ?? null,
          price: snapMatch.price,
          regular: snapMatch.regular,
          cut: snapMatch.cut,
          currency: 'INR',
          expiry: snapMatch.expiry,
          url: snapMatch.url,
          historyLow: snapMatch.historyLow,
          isLowestEver: snapMatch.isLowestEver,
        }
      }
      return null
    },
    [livePrices, itadDeals]
  )

  const safeGames = useMemo(
    () => (Array.isArray(games) ? games.filter((g) => g && (g.title || g.name)) : []),
    [games]
  )

  const sortedGames = useMemo(() => {
    const list = [...safeGames]
    if (sortBy === 'recent') {
      return list.sort((a, b) => {
        const aTime = a?.addedAt
          ? typeof a.addedAt === 'number'
            ? a.addedAt
            : new Date(a.addedAt).getTime()
          : -1
        const bTime = b?.addedAt
          ? typeof b.addedAt === 'number'
            ? b.addedAt
            : new Date(b.addedAt).getTime()
          : -1
        const validA = Number.isFinite(aTime) ? aTime : -1
        const validB = Number.isFinite(bTime) ? bTime : -1
        if (validA === -1 && validB === -1) return 0
        if (validA === -1) return 1
        if (validB === -1) return -1
        return validB - validA
      })
    }
    if (sortBy === 'alpha') {
      return list.sort((a, b) =>
        String(a.title || a.name || '').localeCompare(String(b.title || b.name || ''))
      )
    }

    return list.sort((a, b) => {
      const freeA = findFreeGame(a.title) ? 1 : 0
      const freeB = findFreeGame(b.title) ? 1 : 0
      if (freeA !== freeB) return freeB - freeA

      const dealA = getDealForGame(a)
      const dealB = getDealForGame(b)
      const cutA = dealA ? Number(dealA.cut || 0) : -1
      const cutB = dealB ? Number(dealB.cut || 0) : -1
      if (cutA !== cutB) return cutB - cutA

      const priceA = dealA ? Number(dealA.price ?? 999999) : 999999
      const priceB = dealB ? Number(dealB.price ?? 999999) : 999999
      return priceA - priceB
    })
  }, [safeGames, sortBy, findFreeGame, getDealForGame])

  const { onSaleEntries, waitingEntries } = useMemo(() => {
    const onSale = []
    const waiting = []
    for (const game of sortedGames) {
      const deal = getDealForGame(game)
      const freeGame = findFreeGame(game.title)
      const cardState = resolveCardState(game, deal, freeGame)
      const entry = { game, deal, freeGame, cardState }
      if (cardState === 'free' || cardState === 'sale') {
        onSale.push(entry)
      } else {
        waiting.push(entry)
      }
    }
    return { onSaleEntries: onSale, waitingEntries: waiting }
  }, [sortedGames, findFreeGame, getDealForGame])

  const saleOrFreeCount = onSaleEntries.length

  const {
    items: pagedOnSaleEntries,
    safePage: safeSalePage,
    totalPages: totalSalePages,
  } = useMemo(
    () => paginateList(onSaleEntries, salePage, COLLECTION_PAGE_SIZE),
    [onSaleEntries, salePage]
  )

  const {
    items: pagedWaitingEntries,
    safePage: safeWaitingPage,
    totalPages: totalWaitingPages,
  } = useMemo(
    () => paginateList(waitingEntries, waitingPage, COLLECTION_PAGE_SIZE),
    [waitingEntries, waitingPage]
  )

  function addGame(gameToAdd) {
    if (!gameToAdd || !gameToAdd.title) return
    const key = titleKey(gameToAdd.title)
    if (Array.isArray(ownedGames) && ownedGames.some((g) => titleKey(g?.title || g?.name) === key)) {
      return
    }
    setGames((current) => {
      const list = Array.isArray(current) ? current : []
      if (list.some((g) => titleKey(g.title) === key)) return list
      return [...list, { ...gameToAdd, notify: true, addedAt: gameToAdd.addedAt || Date.now() }]
    })
  }

  function updateGame(title, updates) {
    setGames((current) =>
      current.map((game) =>
        titleKey(game.title) === titleKey(title) ? { ...game, ...updates } : game
      )
    )
  }

  function removeGame(titleToRemove) {
    setGames((current) =>
      current.filter((game) => titleKey(game.title) !== titleKey(titleToRemove))
    )
  }

  return (
    <div className="wl-page">
      <div className="wl-inner">
        <header>
          <p className="wl-eyebrow">YOUR LIST</p>
          <div className="wl-title-row">
            <h1 className="wl-heading">
              Wish<span>list</span>
            </h1>
            <span className="wl-count-pill">
              {safeGames.length} {safeGames.length === 1 ? 'game' : 'games'}
            </span>
          </div>
        </header>

        <section className="wl-banner" aria-label="Wishlist status summary">
          <div className="wl-banner__info">
            <span className="wl-banner__dot" aria-hidden="true" />
            <p className="wl-banner__copy">
              <b>{saleOrFreeCount} of your games</b> are on sale or free right now
              {liveUnavailable && (
                <span className="wl-banner__live-note">· Live price unavailable</span>
              )}
            </p>
          </div>
          <div aria-live="polite">
            {telegramConnected ? (
              <span className="wl-telegram-badge">
                <CheckIcon size={15} strokeWidth={2.6} aria-hidden="true" />
                Telegram connected
              </span>
            ) : (
              <button
                type="button"
                className="wl-telegram-btn"
                onClick={() => onNavigate('account')}
              >
                Connect Telegram
              </button>
            )}
          </div>
        </section>

        <div className="wl-controls">
          <div className="wl-control-group">
            <span className="wl-control-label" id="wl-sensitivity-label">
              ALERT SENSITIVITY
            </span>
            <div
              className="wl-segmented"
              role="group"
              aria-labelledby="wl-sensitivity-label"
            >
              {WISHLIST_SENSITIVITY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`wl-seg-btn ${alertSensitivity === opt.value ? 'is-active' : ''}`}
                  onClick={() => handleSensitivityChange(opt.value)}
                  aria-pressed={alertSensitivity === opt.value}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="wl-control-group">
            <span className="wl-control-label">SORT</span>
            <div className="wl-sort">
              <CustomSelect
                options={WISHLIST_SORT_OPTIONS}
                value={sortBy}
                onChange={(nextSort) => {
                  setSortBy(nextSort)
                  setSalePage(1)
                  setWaitingPage(1)
                }}
                ariaLabel="Sort wishlist"
              />
            </div>
          </div>
        </div>

        <div id="wishlist-tabpanel" aria-label="Wishlist games">
          {games.length === 0 && syncing ? (
            <WishlistSkeleton />
          ) : safeGames.length === 0 ? (
            <div className="wl-empty">
              <div className="wl-empty__icon" aria-hidden="true">
                <StarIcon size={24} />
              </div>
              <h2>Your Wishlist is waiting for its next great game.</h2>
              <p>Track price drops, giveaways, and sale alerts across your favorite titles.</p>
              <div className="wl-empty__actions">
                <button type="button" className="wl-btn" onClick={() => onNavigate('deals')}>
                  Browse Deals
                </button>
                <button
                  type="button"
                  className="wl-btn wl-btn--ghost"
                  onClick={() => onNavigate('free')}
                >
                  See Free Now
                </button>
              </div>

              <div className="wl-starter">
                <span className="wl-starter__kicker">QUICK START</span>
                <h3 className="wl-starter__title">Trending Games to Track</h3>
                <div className="wl-starter__grid">
                  {POPULAR_STARTER_GAMES.map((item) => {
                    const isSaved = safeGames.some(
                      (g) => titleKey(g.title) === titleKey(item.title)
                    )
                    const isOwned =
                      Array.isArray(ownedGames) &&
                      ownedGames.some((g) => titleKey(g?.title || g?.name) === titleKey(item.title))
                    return (
                      <article key={item.title} className="wl-starter-card">
                        <div className="wl-starter-card__media">
                          <SafeImage src={item.image} alt={item.title} fallbackText={item.title} />
                        </div>
                        <div className="wl-starter-card__body">
                          <h4 className="wl-starter-card__title" title={item.title}>
                            {item.title}
                          </h4>
                          <span className="wl-starter-card__meta">{item.genre}</span>
                          <button
                            type="button"
                            className={`wl-starter-card__btn ${isSaved ? 'is-added' : ''} ${isOwned ? 'is-owned' : ''}`}
                            onClick={() => !isSaved && !isOwned && addGame(item)}
                            disabled={isSaved || isOwned}
                            aria-label={
                              isOwned
                                ? `${item.title} is in your library`
                                : `Add ${item.title} to wishlist`
                            }
                            title={
                              isOwned
                                ? 'In Library (Owned)'
                                : isSaved
                                  ? 'In Wishlist'
                                  : 'Add to Wishlist'
                            }
                          >
                            {isOwned ? (
                              <>
                                <CheckIcon size={13} aria-hidden="true" />
                                <span>Owned</span>
                              </>
                            ) : isSaved ? (
                              <>
                                <CheckIcon size={13} aria-hidden="true" />
                                <span>Added</span>
                              </>
                            ) : (
                              <>
                                <span aria-hidden="true">+ </span>
                                <span>Add to Wishlist</span>
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </div>
            </div>
          ) : (
            <>
              {onSaleEntries.length > 0 && (
                <>
                  <h2 className="wl-sec">
                    On sale now
                    <span className="wl-sec__count wl-sec__count--sale">
                      {onSaleEntries.length}
                    </span>
                  </h2>
                  <div className="wl-grid" style={{ marginTop: 18 }}>
                    {pagedOnSaleEntries.map(({ game, deal, freeGame, cardState }) => (
                      <WishlistCard
                        key={titleKey(game.title) || game.sourceId || game.title}
                        game={game}
                        deal={deal}
                        freeGame={freeGame}
                        cardState={cardState}
                        priceLoading={pricesLoading && !deal && !freeGame}
                        alertSensitivity={alertSensitivity}
                        now={now}
                        onRemove={removeGame}
                        onUpdate={updateGame}
                        onOpenGameDetail={onOpenGameDetail}
                      />
                    ))}
                  </div>
                  {onSaleEntries.length > COLLECTION_PAGE_SIZE && (
                    <Pagination
                      currentPage={safeSalePage}
                      totalPages={totalSalePages}
                      onPageChange={(nextPage) => {
                        setSalePage(nextPage)
                        if (typeof window !== 'undefined') {
                          window.scrollTo({ top: 0, behavior: 'smooth' })
                        }
                      }}
                      ariaLabel="On sale wishlist pagination"
                    />
                  )}
                </>
              )}

              {waitingEntries.length > 0 && (
                <>
                  <h2 className={`wl-sec ${onSaleEntries.length > 0 ? 'wl-sec--spaced' : ''}`}>
                    Waiting for a deal
                    <span className="wl-sec__count wl-sec__count--waiting">
                      {waitingEntries.length}
                    </span>
                  </h2>
                  <div className="wl-grid" style={{ marginTop: 18 }}>
                    {pagedWaitingEntries.map(({ game, deal, freeGame, cardState }) => {
                      const checked = isWishlistPriceChecked(game, livePrices, deal)
                      return (
                        <WishlistCard
                          key={titleKey(game.title) || game.sourceId || game.title}
                          game={game}
                          deal={deal}
                          freeGame={freeGame}
                          cardState={cardState}
                          priceLoading={pricesLoading && !deal && !freeGame && !checked}
                          priceChecked={checked}
                          alertSensitivity={alertSensitivity}
                          now={now}
                          onRemove={removeGame}
                          onUpdate={updateGame}
                          onOpenGameDetail={onOpenGameDetail}
                        />
                      )
                    })}
                  </div>
                  {waitingEntries.length > COLLECTION_PAGE_SIZE && (
                    <Pagination
                      currentPage={safeWaitingPage}
                      totalPages={totalWaitingPages}
                      onPageChange={(nextPage) => {
                        setWaitingPage(nextPage)
                        if (typeof window !== 'undefined') {
                          window.scrollTo({ top: 0, behavior: 'smooth' })
                        }
                      }}
                      ariaLabel="Waiting wishlist pagination"
                    />
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
