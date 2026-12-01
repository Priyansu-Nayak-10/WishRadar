export default function GameActions({
  owned,
  wishlisted,
  onToggleOwned,
  onToggleWishlist,
}) {
  return (
    <div className="game-actions">
      <button
        type="button"
        onClick={onToggleOwned}
        aria-pressed={owned}
        className={`game-action ${owned ? 'is-on' : ''}`}
      >
        {owned ? 'Owned' : 'I own this'}
      </button>
      <button
        type="button"
        onClick={owned ? undefined : onToggleWishlist}
        disabled={owned}
        aria-pressed={wishlisted}
        aria-disabled={owned}
        className={`game-action ${wishlisted ? 'is-on' : ''} ${owned ? 'is-disabled' : ''}`}
        title={owned ? 'In Library (Owned)' : wishlisted ? 'Wishlisted' : 'Add to wishlist'}
      >
        {owned ? 'In Library' : wishlisted ? 'Wishlisted' : 'Add to wishlist'}
      </button>
    </div>
  )
}
