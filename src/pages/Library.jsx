import { useState, useMemo } from 'react'
import SafeImage from '../components/SafeImage'
import FullBleedCard from '../components/cards/FullBleedCard'
import { SkeletonBlock } from '../components/Skeleton'
import CustomSelect from '../components/CustomSelect'
import { buildCardImageCandidates } from '../lib/cardImages'
import {
  SearchIcon,
  LibraryIcon,
  CheckIcon,
  ExternalLinkIcon,
  TrashIcon,
} from '../components/icons'

const LIBRARY_SORT_OPTIONS = [
  { value: 'recent', label: 'Recently Added' },
  { value: 'az', label: 'Title A-Z' },
  { value: 'za', label: 'Title Z-A' },
]

function formatLibrarySource(source) {
  if (!source) return 'Added manually'
  if (source === 'deal') return 'Claimed from a deal'
  if (source === 'gamerpower') return 'Claimed free giveaway'
  return source
}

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

export default function Library({ games = [], syncing = false, onAdd, onRemove, onNavigate }) {
  const [searchTerm, setSearchTerm] = useState('')
  const [activePlatform, setActivePlatform] = useState('All')
  const [sortBy, setSortBy] = useState('recent') // 'recent' | 'az' | 'za'

  const filteredGames = useMemo(() => {
    let list = Array.isArray(games) ? [...games] : []

    // 1. Search filter
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase()
      list = list.filter((g) => (g.title || '').toLowerCase().includes(q))
    }

    // 2. Platform filter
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

    // 3. Sorting
    if (sortBy === 'recent') {
      list.sort((a, b) => {
        const aTime = a?.addedAt ? (typeof a.addedAt === 'number' ? a.addedAt : new Date(a.addedAt).getTime()) : -1
        const bTime = b?.addedAt ? (typeof b.addedAt === 'number' ? b.addedAt : new Date(b.addedAt).getTime()) : -1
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

  return (
    <div className="library-page collections-redesign">
      <header className="library-header">
        <div className="library-header__top">
          <div>
            <p className="wr-eyebrow">Your collection</p>
            <h1 className="wr-heading">
              My <em>Library</em>
            </h1>
          </div>
          <span className="wr-count-pill">
            {games.length} {games.length === 1 ? 'game' : 'games'} owned
          </span>
        </div>
      </header>

      {games.length > 0 && (
        <div className="library-toolbar">
          <label className="wr-input library-search">
            <SearchIcon size={16} strokeWidth={2} />
            <input
              type="text"
              placeholder="Search library..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Search owned games"
            />
          </label>

          <div className="library-filters" aria-label="Filter by platform">
            {PLATFORMS.map((platform) => (
              <button
                key={platform}
                type="button"
                className={`wr-chip ${activePlatform === platform ? 'is-active' : ''}`}
                onClick={() => setActivePlatform(platform)}
                aria-pressed={activePlatform === platform}
              >
                {platform}
              </button>
            ))}
          </div>

          <div className="library-sort">
            <CustomSelect
              options={LIBRARY_SORT_OPTIONS}
              value={sortBy}
              onChange={(nextSort) => setSortBy(nextSort)}
              ariaLabel="Sort library"
              prefixLabel="Sort:"
            />
          </div>
        </div>
      )}

      {games.length === 0 && syncing ? (
        <div className="list-sync-state" role="status" aria-busy="true">
          <SkeletonBlock className="list-sync-state__bar" height="12px" radius="999px" />
          <p className="list-sync-state__label">Syncing your lists…</p>
        </div>
      ) : games.length === 0 ? (
        <div className="library-empty">
          <div className="library-empty__icon" aria-hidden="true">
            <LibraryIcon size={28} strokeWidth={1.75} />
          </div>
          <h2>Your library is empty</h2>
          <p>
            Keep track of all your claimed giveaways and purchased games in one place. Mark games as
            owned to build your personal gaming library.
          </p>
          <div className="library-empty__actions">
            <button
              type="button"
              className="lr-button"
              onClick={() => onNavigate?.('free')}
            >
              Browse Free Games
            </button>
            <button
              type="button"
              className="lr-button lr-button--secondary"
              onClick={() => onNavigate?.('deals')}
            >
              Browse Deals
            </button>
          </div>

          <div className="empty-suggestions-shelf">
            <div className="empty-suggestions-header">
              <span className="empty-suggestions-kicker">COMMONLY CLAIMED</span>
              <h3 className="empty-suggestions-title">Add Popular Titles to Library</h3>
            </div>
            <div className="empty-suggestions-grid">
              {POPULAR_STARTER_GAMES.map((item) => {
                const isOwned = games.some(
                  (g) => (g.title || '').trim().toLowerCase() === item.title.trim().toLowerCase()
                )
                return (
                  <article key={item.title} className="empty-suggestion-card">
                    <div className="empty-suggestion-card__media">
                      <SafeImage src={item.image} alt={item.title} fallbackText={item.title} />
                    </div>
                    <div className="empty-suggestion-card__body">
                      <h4 className="empty-suggestion-card__title" title={item.title}>
                        {item.title}
                      </h4>
                      <span className="empty-suggestion-card__meta">{item.platform}</span>
                      <button
                        type="button"
                        className={`empty-suggestion-card__btn ${isOwned ? 'is-added' : ''}`}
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
        <div className="library-empty">
          <h2>No matching games</h2>
          <p>No games in your library match the current search or platform filter.</p>
          <button
            type="button"
            className="lr-button lr-button--ghost"
            onClick={() => {
              setSearchTerm('')
              setActivePlatform('All')
            }}
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="library-grid">
          {filteredGames.map((game) => (
            <FullBleedCard
              key={game.title}
              title={game.title}
              imageCandidates={buildCardImageCandidates({
                steamAppId: game.steamAppId || null,
                image: game.image || null,
              })}
              imageResetKey={`${game.title}|${game.steamAppId || ''}|${game.image || ''}`}
              topLeft={
                <>
                  <span className="wr-badge wr-badge--accent">Owned</span>
                  {game.platform && (
                    <span className="wr-badge wr-badge--neutral" title={game.platform}>
                      {game.platform}
                    </span>
                  )}
                </>
              }
              topRight={
                <button
                  type="button"
                  className="wr-icon-btn wr-icon-btn--sm wr-icon-btn--round wr-icon-btn--danger"
                  onClick={() => onRemove?.(game.title)}
                  aria-label={`Remove ${game.title} from library`}
                  title="Remove from library"
                >
                  <TrashIcon size={16} />
                </button>
              }
              topRightCount={1}
              className="library-card"
            >
              <h2 className="wr-title library-card__title" title={game.title}>
                {game.title}
              </h2>
              <div className="library-card__meta">
                <CheckIcon size={14} />
                <span>{formatLibrarySource(game.source)}</span>
              </div>
              {(() => {
                const storeUrl =
                  game.source === 'deal'
                    ? game.url
                    : game.source === 'gamerpower' && game.sourceId
                      ? `https://www.gamerpower.com/open/${game.sourceId}`
                      : null
                if (!storeUrl) return null
                return (
                  <a
                    href={storeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="wr-cta wr-cta--secondary wr-cta--block library-card__store-btn"
                  >
                    Store page <ExternalLinkIcon size={16} />
                  </a>
                )
              })()}
            </FullBleedCard>
          ))}
        </div>
      )}
    </div>
  )
}
