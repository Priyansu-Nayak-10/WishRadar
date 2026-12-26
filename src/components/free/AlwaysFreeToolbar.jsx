import CustomSelect from '../CustomSelect.jsx'
import MobileFilterSheet, { MobileFilterBar } from '../MobileFilterSheet.jsx'
import { ALWAYS_PLATFORM_OPTIONS, ALWAYS_SORT_OPTIONS } from '../../lib/freeNowHelpers.js'
import { CloseIcon, SearchIcon } from '../icons'

export default function AlwaysFreeToolbar({
  alwaysSearchInput,
  setAlwaysSearchInput,
  alwaysSearch,
  setAlwaysSearch,
  alwaysGenre,
  setAlwaysGenre,
  alwaysPlatform,
  setAlwaysPlatform,
  alwaysSort,
  setAlwaysSort,
  setAlwaysPage,
  alwaysGenresList,
  visibleAlwaysCount,
  filteredAlwaysCount,
  mobileAlwaysSheetOpen,
  setMobileAlwaysSheetOpen,
  mobileAlwaysFilterBtnRef,
  hasAlwaysFilters,
  resetAlwaysFilters,
  syncUrlParams,
}) {
  return (
    <div className="fn-toolbar">
      <div className="fn-always-row">
        <div className="fn-always-search">
          <SearchIcon size={16} />
          <input
            type="text"
            value={alwaysSearchInput}
            onChange={(e) => setAlwaysSearchInput(e.target.value)}
            placeholder={`Search ${visibleAlwaysCount || 416} free games`}
            aria-label="Search always-free games"
          />
          {alwaysSearchInput && (
            <button
              type="button"
              className="fn-search-clear"
              onClick={() => {
                setAlwaysSearchInput('')
                setAlwaysSearch('')
                setAlwaysPage(1)
                syncUrlParams({ alwaysSearch: '', alwaysPage: 1 })
              }}
              aria-label="Clear search"
            >
              <CloseIcon size={14} />
            </button>
          )}
        </div>

        <div className="fn-sort fn-always-desktop-select">
          <CustomSelect
            options={alwaysGenresList}
            value={alwaysGenre}
            ariaLabel="Filter by genre"
            onChange={(nextGenre) => {
              setAlwaysGenre(nextGenre)
              setAlwaysPage(1)
              syncUrlParams({ alwaysGenre: nextGenre, alwaysPage: 1 })
            }}
          />
        </div>

        <div className="fn-sort fn-always-desktop-select">
          <CustomSelect
            options={ALWAYS_PLATFORM_OPTIONS}
            value={alwaysPlatform}
            ariaLabel="Filter by platform"
            onChange={(nextPlatform) => {
              setAlwaysPlatform(nextPlatform)
              setAlwaysPage(1)
              syncUrlParams({ alwaysPlatform: nextPlatform, alwaysPage: 1 })
            }}
          />
        </div>

        <div className="fn-sort fn-always-desktop-select">
          <CustomSelect
            options={ALWAYS_SORT_OPTIONS}
            value={alwaysSort}
            ariaLabel="Sort always-free games"
            prefixLabel="Sort:"
            onChange={(nextSort) => {
              setAlwaysSort(nextSort)
              setAlwaysPage(1)
              syncUrlParams({ alwaysSort: nextSort, alwaysPage: 1 })
            }}
          />
        </div>
      </div>

      <MobileFilterBar
        activeKey={alwaysPlatform}
        filterCount={
          (alwaysGenre !== 'all' ? 1 : 0) +
          (alwaysSort !== 'newest' ? 1 : 0)
        }
        onOpenFilters={() => setMobileAlwaysSheetOpen(true)}
        triggerRef={mobileAlwaysFilterBtnRef}
        ariaLabel="Always free platform filters"
        chips={ALWAYS_PLATFORM_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            className={`fn-chip ${alwaysPlatform === opt.value ? 'is-active' : ''}`}
            onClick={() => {
              setAlwaysPlatform(opt.value)
              setAlwaysPage(1)
              syncUrlParams({ alwaysPlatform: opt.value, alwaysPage: 1 })
            }}
            aria-pressed={alwaysPlatform === opt.value}
          >
            {opt.label}
          </button>
        ))}
      />

      <MobileFilterSheet
        open={mobileAlwaysSheetOpen}
        onClose={() => setMobileAlwaysSheetOpen(false)}
        onReset={resetAlwaysFilters}
        resultCountLabel={`Show ${filteredAlwaysCount} ${filteredAlwaysCount === 1 ? 'game' : 'games'}`}
        title="Filter & Sort Always Free"
        triggerRef={mobileAlwaysFilterBtnRef}
      >
        <div className="mfs-group">
          <span className="mfs-group__label">Sort by</span>
          <div className="mfs-chips">
            {ALWAYS_SORT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`fn-chip ${alwaysSort === opt.value ? 'is-active' : ''}`}
                onClick={() => {
                  setAlwaysSort(opt.value)
                  setAlwaysPage(1)
                  syncUrlParams({ alwaysSort: opt.value, alwaysPage: 1 })
                }}
                aria-pressed={alwaysSort === opt.value}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mfs-group">
          <span className="mfs-group__label">Genre</span>
          <div className="mfs-chips">
            {alwaysGenresList.map((g) => (
              <button
                key={g.value}
                type="button"
                className={`fn-chip ${alwaysGenre === g.value ? 'is-active' : ''}`}
                onClick={() => {
                  setAlwaysGenre(g.value)
                  setAlwaysPage(1)
                  syncUrlParams({ alwaysGenre: g.value, alwaysPage: 1 })
                }}
                aria-pressed={alwaysGenre === g.value}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      </MobileFilterSheet>

      {hasAlwaysFilters && (
        <div className="fn-active-filters" aria-label="Active filters">
          {alwaysSearch.trim() && (
            <button
              type="button"
              className="fn-filter-pill"
              onClick={() => {
                setAlwaysSearchInput('')
                setAlwaysSearch('')
                setAlwaysPage(1)
                syncUrlParams({ alwaysSearch: '', alwaysPage: 1 })
              }}
            >
              <span>Search: &ldquo;{alwaysSearch.trim()}&rdquo;</span>
              <CloseIcon size={12} />
            </button>
          )}
          {alwaysGenre !== 'all' && (
            <button
              type="button"
              className="fn-filter-pill"
              onClick={() => {
                setAlwaysGenre('all')
                setAlwaysPage(1)
                syncUrlParams({ alwaysGenre: 'all', alwaysPage: 1 })
              }}
            >
              <span>Genre: {alwaysGenre}</span>
              <CloseIcon size={12} />
            </button>
          )}
          {alwaysPlatform !== 'all' && (
            <button
              type="button"
              className="fn-filter-pill"
              onClick={() => {
                setAlwaysPlatform('all')
                setAlwaysPage(1)
                syncUrlParams({ alwaysPlatform: 'all', alwaysPage: 1 })
              }}
            >
              <span>Platform: {alwaysPlatform === 'pc' ? 'PC' : 'Browser'}</span>
              <CloseIcon size={12} />
            </button>
          )}
          {alwaysSort !== 'newest' && (
            <button
              type="button"
              className="fn-filter-pill"
              onClick={() => {
                setAlwaysSort('newest')
                setAlwaysPage(1)
                syncUrlParams({ alwaysSort: 'newest', alwaysPage: 1 })
              }}
            >
              <span>
                Sort: {ALWAYS_SORT_OPTIONS.find((o) => o.value === alwaysSort)?.label}
              </span>
              <CloseIcon size={12} />
            </button>
          )}
          <button type="button" className="fn-reset-link" onClick={resetAlwaysFilters}>
            Clear all
          </button>
        </div>
      )}
    </div>
  )
}
