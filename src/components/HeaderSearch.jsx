import { useEffect, useRef, useState } from 'react'
import { SearchIcon, CloseIcon } from './icons'

export default function HeaderSearch({
  submittedQuery = '',
  submittedCategory = 'All',
  onSearchSubmit,
}) {
  const [draft, setDraft] = useState({ submitted: submittedQuery, value: submittedQuery })
  const searchInputRef = useRef(null)

  const query = draft.submitted === submittedQuery ? draft.value : submittedQuery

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

  function submitShellSearch(event) {
    if (event?.preventDefault) event.preventDefault()
    onSearchSubmit?.(query, submittedCategory || 'All')
  }

  return (
    <form
      className="shell-search"
      onSubmit={submitShellSearch}
      role="search"
    >
      <SearchIcon size={15} strokeWidth={2} className="shell-search__leading-icon" aria-hidden="true" />
      <div className="shell-search-combo">
        <input
          ref={searchInputRef}
          value={query}
          onChange={(event) => {
            setDraft({ submitted: submittedQuery, value: event.target.value })
          }}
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
    </form>
  )
}
