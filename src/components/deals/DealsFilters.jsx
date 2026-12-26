import { SlidersHorizontal } from 'lucide-react'
import CustomSelect from '../CustomSelect'
import MobileFilterSheet, { MobileFilterBar } from '../MobileFilterSheet'
import { PRICE_CAP_OPTIONS, DEALS_SORT_OPTIONS } from '../../lib/dealsPageHelpers'
import { RotateCcwIcon } from '../icons'
import { MAX_PRICE_CAP } from '../../lib/dealsData'

export default function DealsFilters({
  store,
  setStore,
  tier,
  setTier,
  minDiscount,
  setMinDiscount,
  sort,
  setSort,
  lowestOnly,
  setLowestOnly,
  wellReviewed,
  setWellReviewed,
  maxPrice,
  setMaxPrice,
  setPage,
  storeChips,
  moreFiltersOpen,
  setMoreFiltersOpen,
  moreFilterCount,
  mobileFiltersOpen,
  setMobileFiltersOpen,
  mobileFilterBtnRef,
  filteredCount,
  isFiltered,
  onResetFilters,
}) {
  return (
    <>
      {/* Mobile Filter Strip + Bottom Sheet (<= 640px) */}
      <MobileFilterBar
        activeKey={store || 'all'}
        filterCount={moreFilterCount + (sort !== 'deals' ? 1 : 0)}
        onOpenFilters={() => setMobileFiltersOpen(true)}
        triggerRef={mobileFilterBtnRef}
        ariaLabel="Deal store filters"
        chips={
          <>
            <button
              type="button"
              className={`dl-ch ${!store ? 'is-active' : ''}`}
              onClick={() => {
                setStore('')
                setPage(1)
              }}
              aria-pressed={!store}
            >
              All stores
            </button>
            {storeChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                className={`dl-ch ${store === chip.id ? 'is-active' : ''}`}
                onClick={() => {
                  setStore(store === chip.id ? '' : chip.id)
                  setPage(1)
                }}
                aria-pressed={store === chip.id}
              >
                {chip.label}
              </button>
            ))}
          </>
        }
      />

      <MobileFilterSheet
        open={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        onReset={onResetFilters}
        resultCountLabel={`Show ${filteredCount} ${filteredCount === 1 ? 'deal' : 'deals'}`}
        title="Filter & Sort Deals"
        triggerRef={mobileFilterBtnRef}
      >
        <div className="mfs-group">
          <span className="mfs-group__label">Sort by</span>
          <div className="mfs-chips">
            {DEALS_SORT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`dl-ch ${sort === opt.value ? 'is-active' : ''}`}
                onClick={() => {
                  setSort(opt.value)
                  setPage(1)
                }}
                aria-pressed={sort === opt.value}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mfs-group">
          <span className="mfs-group__label">Tier</span>
          <div className="mfs-chips">
            {[
              { value: 'all', label: 'All' },
              { value: 'aaa', label: 'AAA' },
              { value: 'aa', label: 'AA' },
              { value: 'indie', label: 'Indie' },
            ].map((t) => (
              <button
                key={t.value}
                type="button"
                className={`dl-ch ${tier === t.value ? 'is-active' : ''}`}
                onClick={() => {
                  setTier(t.value === 'all' ? 'all' : tier === t.value ? 'all' : t.value)
                  setPage(1)
                }}
                aria-pressed={tier === t.value}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mfs-group">
          <span className="mfs-group__label">Minimum discount</span>
          <div className="mfs-chips">
            {[
              { value: '0', label: 'Any' },
              { value: '25', label: '25%+' },
              { value: '50', label: '50%+' },
              { value: '75', label: '75%+' },
            ].map((c) => (
              <button
                key={c.value}
                type="button"
                className={`dl-ch ${minDiscount === c.value ? 'is-active' : ''}`}
                onClick={() => {
                  setMinDiscount(c.value === '0' ? '0' : minDiscount === c.value ? '0' : c.value)
                  setPage(1)
                }}
                aria-pressed={minDiscount === c.value}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mfs-group">
          <span className="mfs-group__label">Max price</span>
          <div className="mfs-chips">
            {PRICE_CAP_OPTIONS.map((opt) => {
              const isActive =
                opt.value >= MAX_PRICE_CAP ? maxPrice >= MAX_PRICE_CAP : maxPrice === opt.value
              return (
                <button
                  key={opt.label}
                  type="button"
                  className={`dl-ch ${isActive ? 'is-active' : ''}`}
                  onClick={() => {
                    setMaxPrice(opt.value)
                    setPage(1)
                  }}
                  aria-pressed={isActive}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="mfs-group">
          <span className="mfs-group__label">Highlights</span>
          <div className="mfs-chips">
            <button
              type="button"
              className={`dl-ch ${lowestOnly ? 'is-active' : ''}`}
              onClick={() => {
                setLowestOnly(!lowestOnly)
                setPage(1)
              }}
              aria-pressed={lowestOnly}
            >
              Lowest ever
            </button>
            <button
              type="button"
              className={`dl-ch ${wellReviewed ? 'is-active' : ''}`}
              onClick={() => {
                setWellReviewed(!wellReviewed)
                setPage(1)
              }}
              aria-pressed={wellReviewed}
            >
              Well reviewed
            </button>
          </div>
        </div>
      </MobileFilterSheet>

      {/* Filters Panel (Desktop / Tablet) */}
      <div className="dl-filters" role="region" aria-label="Deal filters">
        <div className="dl-filters__row">
          <div className="dl-g">
            <span className="dl-lb">STORE</span>
            <button
              type="button"
              className={`dl-ch ${!store ? 'is-active' : ''}`}
              onClick={() => {
                setStore('')
                setPage(1)
              }}
              aria-pressed={!store}
            >
              All stores
            </button>
            {storeChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                className={`dl-ch ${store === chip.id ? 'is-active' : ''}`}
                onClick={() => {
                  setStore(store === chip.id ? '' : chip.id)
                  setPage(1)
                }}
                aria-pressed={store === chip.id}
              >
                {chip.label}
              </button>
            ))}

            <span className="dl-divider" aria-hidden="true" />

            <button
              type="button"
              className={`dl-ch dl-more-toggle ${moreFiltersOpen ? 'is-active' : ''}`}
              onClick={() => setMoreFiltersOpen((prev) => !prev)}
              aria-expanded={moreFiltersOpen}
              aria-controls="deals-more-filters-panel"
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>More filters</span>
              {moreFilterCount > 0 && (
                <span className="dl-more-badge">{moreFilterCount}</span>
              )}
            </button>
          </div>

          <div className="dl-sort">
            <CustomSelect
              options={DEALS_SORT_OPTIONS}
              value={sort}
              ariaLabel="Sort deals"
              prefixLabel="Sort:"
              onChange={(nextSort) => {
                setSort(nextSort)
                setPage(1)
              }}
            />
          </div>
        </div>

        {moreFiltersOpen && (
          <div id="deals-more-filters-panel" className="dl-more-panel">
            <div className="dl-g">
              <span className="dl-lb">TIER</span>
              {[
                { value: 'all', label: 'All' },
                { value: 'aaa', label: 'AAA' },
                { value: 'aa', label: 'AA' },
                { value: 'indie', label: 'Indie' },
              ].map((t) => (
                <button
                  key={t.value}
                  type="button"
                  className={`dl-ch ${tier === t.value ? 'is-active' : ''}`}
                  onClick={() => {
                    setTier(t.value === 'all' ? 'all' : tier === t.value ? 'all' : t.value)
                    setPage(1)
                  }}
                  aria-pressed={tier === t.value}
                >
                  {t.label}
                </button>
              ))}

              <span className="dl-divider" aria-hidden="true" />

              <span className="dl-lb">CUT</span>
              {[
                { value: '0', label: 'Any' },
                { value: '25', label: '25%+' },
                { value: '50', label: '50%+' },
                { value: '75', label: '75%+' },
              ].map((c) => (
                <button
                  key={c.value}
                  type="button"
                  className={`dl-ch ${minDiscount === c.value ? 'is-active' : ''}`}
                  onClick={() => {
                    setMinDiscount(c.value === '0' ? '0' : minDiscount === c.value ? '0' : c.value)
                    setPage(1)
                  }}
                  aria-pressed={minDiscount === c.value}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="dl-g">
              <span className="dl-lb">PRICE</span>
              {PRICE_CAP_OPTIONS.map((opt) => {
                const isActive =
                  opt.value >= MAX_PRICE_CAP ? maxPrice >= MAX_PRICE_CAP : maxPrice === opt.value
                return (
                  <button
                    key={opt.label}
                    type="button"
                    className={`dl-ch ${isActive ? 'is-active' : ''}`}
                    onClick={() => {
                      setMaxPrice(opt.value)
                      setPage(1)
                    }}
                    aria-pressed={isActive}
                  >
                    {opt.label}
                  </button>
                )
              })}

              <span className="dl-divider" aria-hidden="true" />

              <button
                type="button"
                className={`dl-ch ${lowestOnly ? 'is-active' : ''}`}
                onClick={() => {
                  setLowestOnly(!lowestOnly)
                  setPage(1)
                }}
                aria-pressed={lowestOnly}
                title="Filter by games at their lowest recorded price"
              >
                Lowest ever
              </button>

              <button
                type="button"
                className={`dl-ch ${wellReviewed ? 'is-active' : ''}`}
                onClick={() => {
                  setWellReviewed(!wellReviewed)
                  setPage(1)
                }}
                aria-pressed={wellReviewed}
                title="Show only games with 75%+ positive reviews"
              >
                Well reviewed
              </button>

              {isFiltered && (
                <button
                  type="button"
                  className="dl-reset-link"
                  onClick={onResetFilters}
                  title="Reset all filters to default"
                >
                  <RotateCcwIcon size={12} strokeWidth={2.5} />
                  Reset filters
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
