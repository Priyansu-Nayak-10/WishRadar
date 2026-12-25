import { useState, useMemo, memo } from 'react'
import '../styles/libraryPage.css'
import SafeImage from '../components/SafeImage'
import { SkeletonBlock } from '../components/Skeleton'
import CustomSelect from '../components/CustomSelect'
import Pagination from '../components/Pagination'
import { COLLECTION_PAGE_SIZE, paginateList } from '../lib/listPagination'
import {
  buildCardImageCandidates,
  getTitleFallbackStyle,
  useCardImage,
} from '../lib/cardImages'
import { mapSavedGameToModalInput } from '../lib/modalInputs'
import {
  SearchIcon,
  LibraryIcon,
  CheckIcon,
  TrashIcon,
} from '../components/icons'

const LIBRARY_SORT_OPTIONS = [
  { value: 'recent', label: 'Recently added' },
  { value: 'az', label: 'Title A-Z' },
  { value: 'za', label: 'Title Z-A' },
]

const PLATFORMS = ['All', 'PC', 'Steam', 'Epic Games', 'GOG', 'PlayStation', 'Xbox']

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

function getSourcePresentation(source) {
  if (source === 'gamerpower') {
    return { label: 'Free', variant: 'free' }
  }
  if (source === 'deal') {
    return { label: 'Claimed from a deal', variant: 'deal' }
  }
  if (!source) {
    return { label: 'Added manually', variant: 'manual' }
  }
  return { label: source, variant: 'manual' }
}

const LibraryCard = memo(function LibraryCard({ game, onRemove, onOpenGameDetail }) {
  const imageCandidates = useMemo(
    () =>
      buildCardImageCandidates({
        steamAppId: game.steamAppId || null,
        image: game.image || null,
      }),
    [game.steamAppId, game.image]
  )
  const imageResetKey = `${game.title}|${game.steamAppId || ''}|${game.image || ''}`
  const { currentCandidate, handleImageError } = useCardImage(imageCandidates, imageResetKey)
  const fallback = getTitleFallbackStyle(game.title)
  const sourceInfo = getSourcePresentation(game.source)

  return (
    <article className="lib-card">
      <div className="lib-card__art">
        {currentCandidate ? (
          <img
            src={currentCandidate.src}
            alt={game.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="lib-card__img"
            onError={handleImageError}
          />
        ) : (
          <div
            className="lib-card__fallback"
            style={{ backgroundColor: fallback.bg }}
            aria-hidden="true"
          >
            <span>{fallback.initials}</span>
          </div>
        )}
        <div className="lib-card__fade" aria-hidden="true" />
        <div className="lib-card__badges">
          <span className="lib-badge-owned">
            <CheckIcon size={12} strokeWidth={3.5} aria-hidden="true" />
            OWNED
          </span>
          {game.platform && (
            <span className="lib-badge-platform" title={game.platform}>
              {game.platform}
            </span>
          )}
        </div>
        <button
          type="button"
          className="lib-card__remove"
          onClick={() => onRemove?.(game.title)}
          aria-label={`Remove ${game.title} from library`}
          title="Remove from library"
        >
          <TrashIcon size={18} strokeWidth={2} />
        </button>
      </div>

      <div className="lib-card__info">
        <h3 className="lib-card__title" title={game.title}>
          <button
            type="button"
            className="wr-card-open-btn lib-card__title-btn"
            onClick={(e) =>
              onOpenGameDetail?.(
                mapSavedGameToModalInput(game, { source: 'library' }),
                e.currentTarget
              )
            }
            aria-label={`View details for ${game.title}`}
          >
            {game.title}
          </button>
        </h3>
        <span className={`lib-source-pill lib-source-pill--${sourceInfo.variant}`}>
          {sourceInfo.label}
        </span>
      </div>
    </article>
  )
})

function LibrarySkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Syncing your library">
      <div className="lib-stats" aria-hidden="true">
        {[0, 1, 2, 3].map((idx) => (
          <div className="lib-stat" key={`stat-skel-${idx}`}>
            <SkeletonBlock width="48px" height="34px" radius="8px" />
            <SkeletonBlock width="110px" height="14px" radius="6px" style={{ marginTop: 6 }} />
          </div>
        ))}
      </div>

      <div className="lib-skeleton-toolbar" aria-hidden="true" style={{ marginTop: 22 }}>
        <div className="lib-skeleton-toolbar__left">
          <SkeletonBlock width="260px" height="44px" radius="14px" />
          {[52, 52, 74, 102, 62, 104, 62].map((w, idx) => (
            <SkeletonBlock key={`chip-skel-${idx}`} width={`${w}px`} height="40px" radius="999px" />
          ))}
        </div>
        <SkeletonBlock width="164px" height="40px" radius="12px" />
      </div>

      <div className="lib-grid" aria-hidden="true" style={{ marginTop: 22 }}>
        {Array.from({ length: 8 }, (_, idx) => (
          <article className="lib-card lib-card--skeleton" key={`card-skel-${idx}`}>
            <div className="lib-card__art">
              <SkeletonBlock width="100%" height="100%" radius="0" />
            </div>
            <div className="lib-card__info">
              <SkeletonBlock width="84%" height="18px" radius="6px" style={{ marginTop: 4 }} />
              <SkeletonBlock width="58%" height="18px" radius="6px" />
              <SkeletonBlock width="96px" height="24px" radius="999px" />
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}

export default function Library({ games = [], syncing = false, onAdd, onRemove, onNavigate, onOpenGameDetail }) {
  const [searchTerm, setSearchTerm] = useState('')
  const [activePlatform, setActivePlatform] = useState('All')
  const [sortBy, setSortBy] = useState('recent') // 'recent' | 'az' | 'za'
  const [page, setPage] = useState(1)

  const stats = useMemo(() => {
    const list = Array.isArray(games) ? games : []
    let deals = 0
    let free = 0
    let manual = 0
    for (const g of list) {
      if (g?.source === 'deal') deals += 1
      else if (g?.source === 'gamerpower') free += 1
      else manual += 1
    }
    return {
      total: list.length,
      deals,
      free,
      manual,
    }
  }, [games])

  const filteredGames = useMemo(() => {
    let list = Array.isArray(games) ? [...games] : []

    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase()
      list = list.filter((g) => (g.title || '').toLowerCase().includes(q))
    }

    if (activePlatform !== 'All') {
      const target = activePlatform.toLowerCase()
      list = list.filter((g) => {
        const plat = (g.platform || '').toLowerCase()
        if (target === 'pc') return plat.includes('pc') || plat.includes('windows')
        if (target === 'steam') return plat.includes('steam')
        if (target === 'epic games') return plat.includes('epic')
        if (target === 'gog') return plat.includes('gog')
        if (target === 'playstation') return plat.includes('ps') || plat.includes('playstation')
        if (target === 'xbox') return plat.includes('xbox')
        return plat.includes(target)
      })
    }

    if (sortBy === 'recent') {
      list.sort((a, b) => {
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
    } else if (sortBy === 'az') {
      list.sort((a, b) => (a.title || '').localeCompare(b.title || ''))
    } else if (sortBy === 'za') {
      list.sort((a, b) => (b.title || '').localeCompare(a.title || ''))
    }

    return list
  }, [games, searchTerm, activePlatform, sortBy])

  const {
    items: pagedGames,
    safePage,
    totalPages,
  } = useMemo(
    () => paginateList(filteredGames, page, COLLECTION_PAGE_SIZE),
    [filteredGames, page]
  )

  return (
    <div className="lib-page">
      <div className="lib-inner">
        <header className="lib-header">
          <div>
            <p className="lib-eyebrow">YOUR COLLECTION</p>
            <h1 className="lib-heading">
              My <span>Library</span>
            </h1>
          </div>
          <span className="lib-count-pill">
            {stats.total} {stats.total === 1 ? 'game' : 'games'} owned
          </span>
        </header>

        {stats.total > 0 && (
          <>
            <div className="lib-stats">
              <div className="lib-stat">
                <b className="lib-stat__value">{stats.total}</b>
                <span className="lib-stat__label">Games owned</span>
              </div>
              <div className="lib-stat">
                <b className="lib-stat__value lib-stat__value--deals">{stats.deals}</b>
                <span className="lib-stat__label">Claimed from deals</span>
              </div>
              <div className="lib-stat">
                <b className="lib-stat__value lib-stat__value--free">{stats.free}</b>
                <span className="lib-stat__label">Free claims</span>
              </div>
              <div className="lib-stat">
                <b className="lib-stat__value lib-stat__value--manual">{stats.manual}</b>
                <span className="lib-stat__label">Added manually</span>
              </div>
            </div>

            <div className="lib-toolbar">
              <div className="lib-toolbar__left">
                <label className="lib-search">
                  <SearchIcon size={17} strokeWidth={2} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Search library…"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value)
                      setPage(1)
                    }}
                    aria-label="Search owned games"
                  />
                </label>

                <div className="lib-filters" role="group" aria-label="Filter by platform">
                  {PLATFORMS.map((platform) => (
                    <button
                      key={platform}
                      type="button"
                      className={`lib-chip ${activePlatform === platform ? 'is-active' : ''}`}
                      onClick={() => {
                        setActivePlatform(platform)
                        setPage(1)
                      }}
                      aria-pressed={activePlatform === platform}
                    >
                      {platform}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lib-sort">
                <CustomSelect
                  options={LIBRARY_SORT_OPTIONS}
                  value={sortBy}
                  onChange={(nextSort) => {
                    setSortBy(nextSort)
                    setPage(1)
                  }}
                  ariaLabel="Sort library"
                  prefixLabel="Sort:"
                />
              </div>
            </div>
          </>
        )}

        {stats.total === 0 && syncing ? (
          <LibrarySkeleton />
        ) : stats.total === 0 ? (
          <div className="lib-empty">
            <div className="lib-empty__icon" aria-hidden="true">
              <LibraryIcon size={28} strokeWidth={1.75} />
            </div>
            <h2>Your library is empty</h2>
            <p>
              Keep track of all your claimed giveaways and purchased games in one place. Mark games
              as owned to build your personal gaming library.
            </p>
            <div className="lib-empty__actions">
              <button
                type="button"
                className="lib-btn"
                onClick={() => onNavigate?.('free')}
              >
                Browse Free Games
              </button>
              <button
                type="button"
                className="lib-btn lib-btn--secondary"
                onClick={() => onNavigate?.('deals')}
              >
                Browse Deals
              </button>
            </div>

            <div className="lib-starter">
              <div className="lib-starter__header">
                <span className="lib-starter__kicker">COMMONLY CLAIMED</span>
                <h3 className="lib-starter__title">Add Popular Titles to Library</h3>
              </div>
              <div className="lib-starter__grid">
                {POPULAR_STARTER_GAMES.map((item) => {
                  const isOwned = games.some(
                    (g) => (g.title || '').trim().toLowerCase() === item.title.trim().toLowerCase()
                  )
                  return (
                    <article key={item.title} className="lib-starter-card">
                      <div className="lib-starter-card__media">
                        <SafeImage src={item.image} alt={item.title} fallbackText={item.title} />
                      </div>
                      <div className="lib-starter-card__body">
                        <h4 className="lib-starter-card__title" title={item.title}>
                          {item.title}
                        </h4>
                        <span className="lib-starter-card__meta">{item.platform}</span>
                        <button
                          type="button"
                          className={`lib-starter-card__btn ${isOwned ? 'is-added' : ''}`}
                          onClick={() => !isOwned && onAdd?.(item)}
                          disabled={isOwned}
                          aria-label={`Add ${item.title} to library`}
                        >
                          {isOwned ? (
                            <>
                              <CheckIcon size={13} aria-hidden="true" />
                              <span>In Library</span>
                            </>
                          ) : (
                            <>
                              <span aria-hidden="true">+ </span>
                              <span>Add to Library</span>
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
        ) : filteredGames.length === 0 ? (
          <div className="lib-empty">
            <h2>No matching games</h2>
            <p>No games in your library match the current search or platform filter.</p>
            <button
              type="button"
              className="lib-btn lib-btn--ghost"
              onClick={() => {
                setSearchTerm('')
                setActivePlatform('All')
              }}
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <>
            <div className="lib-grid">
              {pagedGames.map((game) => (
                <LibraryCard
                  key={game.title}
                  game={game}
                  onRemove={onRemove}
                  onOpenGameDetail={onOpenGameDetail}
                />
              ))}
              <button
                type="button"
                className="lib-card lib-card--add"
                onClick={() => {
                  const searchInput =
                    typeof document !== 'undefined'
                      ? document.querySelector('.shell-search input')
                      : null
                  if (searchInput && typeof searchInput.focus === 'function') {
                    searchInput.focus()
                    return
                  }
                  onNavigate?.('discover')
                }}
              >
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#3AA0FF"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
                <b>Add a game</b>
                <span>Track one you own elsewhere</span>
              </button>
            </div>
            {filteredGames.length > COLLECTION_PAGE_SIZE && (
              <Pagination
                currentPage={safePage}
                totalPages={totalPages}
                onPageChange={(nextPage) => {
                  setPage(nextPage)
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }
                }}
                ariaLabel="Library pagination"
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}
