import { useEffect, useRef, useState } from 'react'
import { SearchIcon, ChevronDownIcon, CloseIcon } from './icons'

export default function HeaderSearch({
  submittedQuery = '',
  submittedCategory = 'All',
  onSearchSubmit,
}) {
  const [query, setQuery] = useState(submittedQuery)
  const [category, setCategory] = useState(submittedCategory)
  const searchInputRef = useRef(null)

  useEffect(() => {
    setQuery(submittedQuery)
  }, [submittedQuery])

  useEffect(() => {
    setCategory(submittedCategory)
  }, [submittedCategory])

  function submitShellSearch(event) {
    if (event?.preventDefault) event.preventDefault()
    onSearchSubmit?.(query, category)
  }

  return (
    <form
      className="shell-search"
      onSubmit={submitShellSearch}
      role="search"
    >
      <label className="shell-category">
        <span className="sr-only">Search category</span>
        <select
          value={category}
          onChange={(event) => {
            setCategory(event.target.value)
          }}
        >
          {['All', 'PC', 'PlayStation', 'Xbox'].map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
        <ChevronDownIcon size={14} className="shell-category__chevron" />
      </label>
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
