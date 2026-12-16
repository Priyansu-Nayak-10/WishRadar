import { useEffect, useMemo, useRef, useState } from 'react'
import { SearchIcon, CloseIcon } from './icons'
import { useDeals } from '../lib/dealsData'
import { fetchItadSearch } from '../lib/discoverApi'
import {
  mapLiveItemToModalInput,
  mergeAndRankLiveResults,
  searchLocalCatalog,
} from '../lib/liveSearch'
import { normalizeSearchText } from '../lib/searchNormalize'

const DEBOUNCE_MS = 260
const MAX_DROPDOWN_RESULTS = 8
const LISTBOX_ID = 'header-search-results'
const liveSearchCache = new Map()

export default function HeaderSearch({
  submittedQuery = '',
  submittedCategory = 'All',
  onSearchSubmit,
  onSelectGame,
  freeGames = [],
  wishlist = [],
  library = [],
}) {
  const [draft, setDraft] = useState({ submitted: submittedQuery, value: submittedQuery })
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [upstreamState, setUpstreamState] = useState({
    normKey: '',
    status: 'idle',
    results: [],
  })

  const formRef = useRef(null)
  const searchInputRef = useRef(null)
  const abortRef = useRef(null)
  const requestSeqRef = useRef(0)

  const { deals } = useDeals()

  const query = draft.submitted === submittedQuery ? draft.value : submittedQuery
  const trimmedQuery = query.trim()
  const normKey = useMemo(() => normalizeSearchText(trimmedQuery), [trimmedQuery])
  const hasMinLength = trimmedQuery.length >= 2 && normKey.length >= 2

  const localResults = useMemo(() => {
    if (!hasMinLength) return []
    return searchLocalCatalog(trimmedQuery, { deals, freeGames, wishlist, library })
  }, [hasMinLength, trimmedQuery, deals, freeGames, wishlist, library])

  const cachedUpstream = hasMinLength ? liveSearchCache.get(normKey) || null : null
  const isCurrentUpstream = upstreamState.normKey === normKey

  const activeUpstreamResults = useMemo(() => {
    if (cachedUpstream) return cachedUpstream
    return isCurrentUpstream ? upstreamState.results : []
  }, [cachedUpstream, isCurrentUpstream, upstreamState.results])

  const upstreamLoading = Boolean(
    isOpen &&
      hasMinLength &&
      !cachedUpstream &&
      (!isCurrentUpstream || upstreamState.status === 'loading')
  )
  const upstreamError = Boolean(isCurrentUpstream && upstreamState.status === 'error' && !cachedUpstream)

  const results = useMemo(() => {
    if (!hasMinLength) return []
    return mergeAndRankLiveResults(
      localResults,
      activeUpstreamResults,
      trimmedQuery,
      MAX_DROPDOWN_RESULTS
    )
  }, [hasMinLength, localResults, activeUpstreamResults, trimmedQuery])

  // Slash shortcut to focus search
  useEffect(() => {
    function handleSlashFocus(event) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      const tag = event.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) {
        return
      }
      event.preventDefault()
      searchInputRef.current?.focus()
    }
    window.addEventListener('keydown', handleSlashFocus)
    return () => window.removeEventListener('keydown', handleSlashFocus)
  }, [])

  // Click outside closes dropdown
  useEffect(() => {
    function handleOutside(event) {
      if (formRef.current && !formRef.current.contains(event.target)) {
        setIsOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  // Debounced live upstream search with AbortController & stale-response guard
  useEffect(() => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }

    if (!isOpen || !hasMinLength || liveSearchCache.has(normKey)) {
      return undefined
    }

    const seq = ++requestSeqRef.current
    const controller = new AbortController()
    abortRef.current = controller

    const timer = setTimeout(async () => {
      setUpstreamState((prev) =>
        prev.normKey === normKey && prev.status === 'loading'
          ? prev
          : { normKey, status: 'loading', results: [] }
      )
      try {
        const fetched = await fetchItadSearch(trimmedQuery, {
          limit: MAX_DROPDOWN_RESULTS,
          signal: controller.signal,
        })
        if (controller.signal.aborted || requestSeqRef.current !== seq) return
        const safeResults = Array.isArray(fetched) ? fetched : []
        liveSearchCache.set(normKey, safeResults)
        setUpstreamState({ normKey, status: 'done', results: safeResults })
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted || requestSeqRef.current !== seq) {
          return
        }
        setUpstreamState({ normKey, status: 'error', results: [] })
      }
    }, DEBOUNCE_MS)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [isOpen, hasMinLength, normKey, trimmedQuery])

  function handleSelectOption(item) {
    if (!item) return
    setIsOpen(false)
    setActiveIndex(-1)
    onSelectGame?.(mapLiveItemToModalInput(item), searchInputRef.current)
  }

  function submitShellSearch(event) {
    if (event?.preventDefault) event.preventDefault()
    if (isOpen && activeIndex >= 0 && results[activeIndex]) {
      handleSelectOption(results[activeIndex])
      return
    }
    setIsOpen(false)
    setActiveIndex(-1)
    onSearchSubmit?.(query, submittedCategory || 'All')
  }

  function handleKeyDown(event) {
    if (!showDropdown && event.key === 'ArrowDown' && hasMinLength) {
      setIsOpen(true)
      setActiveIndex(0)
      return
    }
    if (!showDropdown) return

    if (event.key === 'ArrowDown') {
      if (results.length === 0) return
      event.preventDefault()
      setActiveIndex((prev) => (prev + 1) % results.length)
    } else if (event.key === 'ArrowUp') {
      if (results.length === 0) return
      event.preventDefault()
      setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1))
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setIsOpen(false)
      setActiveIndex(-1)
    }
  }

  const showDropdown = isOpen && hasMinLength
  const activeOptionId =
    showDropdown && activeIndex >= 0 && results[activeIndex]
      ? `${LISTBOX_ID}-opt-${activeIndex}`
      : undefined

  return (
    <form
      ref={formRef}
      className="shell-search"
      onSubmit={submitShellSearch}
      role="search"
    >
      <SearchIcon size={15} strokeWidth={2} className="shell-search__leading-icon" aria-hidden="true" />
      <div className="shell-search-combo">
        <input
          ref={searchInputRef}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showDropdown}
          aria-controls={LISTBOX_ID}
          aria-activedescendant={activeOptionId}
          value={query}
          onFocus={() => {
            if (hasMinLength) setIsOpen(true)
          }}
          onChange={(event) => {
            const nextVal = event.target.value
            setDraft({ submitted: submittedQuery, value: nextVal })
            setActiveIndex(-1)
            setIsOpen(nextVal.trim().length >= 2)
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search games, editions, or bundles..."
          aria-label="Search all games across PC and consoles"
          autoComplete="off"
        />
        {query ? (
          <button
            type="button"
            className="shell-search-clear"
            aria-label="Clear search"
            onClick={() => {
              setDraft({ submitted: submittedQuery, value: '' })
              setIsOpen(false)
              setActiveIndex(-1)
              searchInputRef.current?.focus()
            }}
          >
            <CloseIcon size={15} />
          </button>
        ) : (
          <kbd className="shell-search__kbd" aria-hidden="true">/</kbd>
        )}
      </div>
      <button type="submit" aria-label="Search">
        <SearchIcon size={15} strokeWidth={2.2} />
      </button>

      {showDropdown && (
        <div
          id={LISTBOX_ID}
          role="listbox"
          aria-label="Search suggestions"
          className="shell-search-dropdown"
        >
          {results.map((item, idx) => {
            const isSelected = idx === activeIndex
            return (
              <button
                key={item.id || `${item.title}-${idx}`}
                id={`${LISTBOX_ID}-opt-${idx}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`shell-search-option ${isSelected ? 'is-active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelectOption(item)}
              >
                {item.image ? (
                  <img
                    src={item.image}
                    alt=""
                    className="shell-search-option__thumb"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="shell-search-option__thumb shell-search-option__thumb--fallback" aria-hidden="true">
                    {item.title.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="shell-search-option__copy">
                  <span className="shell-search-option__title">{item.title}</span>
                  {item.store && <span className="shell-search-option__store">{item.store}</span>}
                </span>
                {item.priceLabel && (
                  <span className={`shell-search-option__price ${item.isFree ? 'is-free' : ''}`}>
                    {item.cut > 0 && <span className="shell-search-option__cut">-{item.cut}%</span>}
                    <span>{item.priceLabel}</span>
                  </span>
                )}
              </button>
            )
          })}

          {upstreamLoading && results.length === 0 && (
            <div className="shell-search-status" role="status">
              Searching games...
            </div>
          )}

          {!upstreamLoading && !upstreamError && results.length === 0 && (
            <div className="shell-search-status">
              No games found for &ldquo;{trimmedQuery}&rdquo;
            </div>
          )}

          {upstreamError && (
            <div className="shell-search-status shell-search-status--warn">
              {results.length > 0
                ? 'Showing local matches — live catalog unavailable right now.'
                : 'Could not load live search results right now.'}
            </div>
          )}
        </div>
      )}
    </form>
  )
}
