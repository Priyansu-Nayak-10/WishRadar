import { useEffect, useRef, useState } from 'react'
import { SearchIcon, CloseIcon } from './icons'

export default function HeaderSearch({
  submittedQuery = '',
  submittedCategory = 'All',
  onSearchSubmit,
}) {
  const [query, setQuery] = useState(submittedQuery)
  const searchInputRef = useRef(null)

  useEffect(() => {
    setQuery(submittedQuery)
  }, [submittedQuery])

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
      <div className="shell-search-combo">
        <input
          ref={searchInputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
          }}
          placeholder="Search games"
          aria-label="Search all games across PC and consoles"
          autoComplete="off"
        />
        {Boolean(query) && (
          <button
            type="button"
            className="shell-search-clear"
            aria-label="Clear search"
            onClick={() => {
              setQuery('')
              searchInputRef.current?.focus()
            }}
          >
            <CloseIcon size={16} />
          </button>
        )}
      </div>
      <button type="submit" aria-label="Search">
        <SearchIcon size={16} strokeWidth={2} />
      </button>
    </form>
  )
}
