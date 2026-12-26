import CustomSelect from '../CustomSelect.jsx'
import MobileFilterSheet, { MobileFilterBar } from '../MobileFilterSheet.jsx'
import { SkeletonBlock } from '../Skeleton.jsx'
import { CLAIM_TYPE_TABS, SORT_OPTIONS } from '../../lib/freeNowHelpers.js'
import { RotateCcwIcon } from '../icons'

export default function ClaimNowToolbar({
  store,
  setStore,
  claimType,
  setClaimType,
  sort,
  showOwned,
  setShowOwned,
  mobileClaimSheetOpen,
  setMobileClaimSheetOpen,
  mobileClaimFilterBtnRef,
  visibleStoreChips,
  typeCounts,
  hiddenOwnedCount,
  filteredClaimCount,
  loading,
  handleStoreSelect,
  handleSortSelect,
  syncUrlParams,
}) {
  return (
    <>
      <MobileFilterBar
        activeKey={store}
        filterCount={
          (claimType !== 'games' ? 1 : 0) +
          (sort !== 'ending' ? 1 : 0) +
          (showOwned ? 1 : 0)
        }
        onOpenFilters={() => setMobileClaimSheetOpen(true)}
        triggerRef={mobileClaimFilterBtnRef}
        ariaLabel="Free game store filters"
        chips={visibleStoreChips.map((chip) => (
          <button
            key={chip.value}
            type="button"
            className={`fn-chip ${store === chip.value ? 'is-active' : ''}`}
            onClick={() => handleStoreSelect(chip.value)}
            aria-pressed={store === chip.value}
          >
            {chip.label}
          </button>
        ))}
      />

      <MobileFilterSheet
        open={mobileClaimSheetOpen}
        onClose={() => setMobileClaimSheetOpen(false)}
        onReset={() => {
          setClaimType('games')
          handleStoreSelect('all')
          handleSortSelect('ending')
          setShowOwned(false)
          syncUrlParams({ claimType: 'games', store: 'all', sort: 'ending' })
        }}
        resultCountLabel={`Show ${filteredClaimCount} ${filteredClaimCount === 1 ? 'result' : 'results'}`}
        title="Filter & Sort Free Games"
        triggerRef={mobileClaimFilterBtnRef}
      >
        <div className="mfs-group">
          <span className="mfs-group__label">Offer type</span>
          <div className="mfs-chips">
            {CLAIM_TYPE_TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                className={`fn-chip ${claimType === t.value ? 'is-active' : ''}`}
                onClick={() => {
                  setClaimType(t.value)
                  setStore('all')
                  syncUrlParams({ claimType: t.value, store: 'all' })
                }}
                aria-pressed={claimType === t.value}
              >
                {t.label} ({typeCounts[t.value]})
              </button>
            ))}
          </div>
        </div>

        <div className="mfs-group">
          <span className="mfs-group__label">Sort by</span>
          <div className="mfs-chips">
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`fn-chip ${sort === opt.value ? 'is-active' : ''}`}
                onClick={() => handleSortSelect(opt.value)}
                aria-pressed={sort === opt.value}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {hiddenOwnedCount > 0 && (
          <div className="mfs-group">
            <span className="mfs-group__label">Library</span>
            <div className="mfs-chips">
              <button
                type="button"
                className={`fn-chip ${showOwned ? 'is-active' : ''}`}
                onClick={() => setShowOwned(!showOwned)}
                aria-pressed={showOwned}
              >
                {showOwned ? `Showing ${hiddenOwnedCount} owned` : `Show ${hiddenOwnedCount} owned`}
              </button>
            </div>
          </div>
        )}
      </MobileFilterSheet>

      <div className="fn-toolbar fn-toolbar--claim">
        <div className="fn-toolbar__top">
          <div className="fn-toolbar__left">
            <div className="fn-type-track" role="tablist" aria-label="Offer type">
              {CLAIM_TYPE_TABS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  role="tab"
                  aria-selected={claimType === t.value}
                  className={`fn-sg fn-sg--sm ${claimType === t.value ? 'is-active' : ''}`}
                  onClick={() => {
                    setClaimType(t.value)
                    setStore('all')
                    syncUrlParams({ claimType: t.value, store: 'all' })
                  }}
                >
                  <span>{t.label}</span>
                  {loading && typeCounts[t.value] === 0 ? (
                    <SkeletonBlock width="20px" height="14px" radius="999px" />
                  ) : (
                    <span className="fn-sg__count">{typeCounts[t.value]}</span>
                  )}
                </button>
              ))}
            </div>

            <span className="fn-divider" aria-hidden="true" />

            {visibleStoreChips.map((chip) => (
              <button
                key={chip.value}
                type="button"
                className={`fn-chip ${store === chip.value ? 'is-active' : ''}`}
                onClick={() => handleStoreSelect(chip.value)}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="fn-sort">
            <CustomSelect
              options={SORT_OPTIONS}
              value={sort}
              ariaLabel="Sort free games"
              prefixLabel="Sort:"
              onChange={(nextSort) => handleSortSelect(nextSort)}
            />
          </div>
        </div>

        {(hiddenOwnedCount > 0 || store !== 'all' || sort !== 'ending' || showOwned) && (
          <div className="fn-toolbar__meta">
            {hiddenOwnedCount > 0 && (
              <span>
                {hiddenOwnedCount} owned {hiddenOwnedCount === 1 ? 'game' : 'games'} hidden ·{' '}
                <button
                  type="button"
                  className="fn-meta-link"
                  onClick={() => setShowOwned(!showOwned)}
                  aria-pressed={showOwned}
                >
                  {showOwned ? 'Hide' : 'Show'}
                </button>
              </span>
            )}

            {(store !== 'all' || sort !== 'ending' || showOwned) && (
              <button
                type="button"
                className="fn-reset-link"
                onClick={() => {
                  handleStoreSelect('all')
                  handleSortSelect('ending')
                  setShowOwned(false)
                }}
                title="Reset filters to default"
              >
                <RotateCcwIcon size={12} strokeWidth={2.5} />
                Reset filters
              </button>
            )}
          </div>
        )}
      </div>
    </>
  )
}
