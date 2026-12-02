import { useRef, useState } from 'react'
import { SearchIcon, CloseIcon } from './icons'

export default function HeaderSearch({
  submittedQuery = '',
  submittedCategory = 'All',
  onSearchSubmit,
}) {
  const [draft, setDraft] = useState({ submitted: submittedQuery, value: submittedQuery })
  const searchInputRef = useRef(null)

  const query = draft.submitted === submittedQuery ? draft.value : submittedQuery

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
            setDraft({ submitted: submittedQuery, value: event.target.value })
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
              setDraft({ submitted: submittedQuery, value: '' })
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
