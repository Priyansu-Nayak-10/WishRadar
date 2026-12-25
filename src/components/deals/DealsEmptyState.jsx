export default function DealsEmptyState({ onResetFilters }) {
  return (
    <div className="dl-empty">
      <h3>No deals match these filters.</h3>
      <p>
        Try adjusting your search query, increasing the maximum price, or lowering the
        minimum discount.
      </p>
      <button type="button" className="dl-reset-btn" onClick={onResetFilters}>
        Reset filters
      </button>
    </div>
  )
}
