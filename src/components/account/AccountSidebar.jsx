import Avatar from '../Avatar.jsx'
import { getAvatar } from '../../data/avatars.js'

export default function AccountSidebar({
  email,
  displayName,
  avatarId,
  libraryCount = 0,
  wishlistCount = 0,
  onSignOut,
  signingOut = false,
  onNavigate,
}) {
  const avatar = getAvatar(avatarId)

  return (
    <aside className="account-sidebar-card">
      <div className="account-sidebar-profile">
        <div className="account-sidebar-avatar-wrap">
          <Avatar avatarId={avatarId} size={96} />
        </div>
        <h2 className="account-sidebar-name">{displayName}</h2>
        <span className="account-sidebar-badge">{avatar.label}</span>
        <span className="account-sidebar-email">{email}</span>
      </div>

      <div className="account-sidebar-divider" />

      {/* Library & Wishlist Quick Stats */}
      <div className="account-sidebar-stats">
        <button
          type="button"
          className="account-stat-box"
          onClick={() => onNavigate?.('library')}
        >
          <span className="stat-number">{libraryCount}</span>
          <span className="stat-label">Claimed Games</span>
        </button>
        <button
          type="button"
          className="account-stat-box"
          onClick={() => onNavigate?.('wishlist')}
        >
          <span className="stat-number">{wishlistCount}</span>
          <span className="stat-label">Wishlisted</span>
        </button>
      </div>

      <div className="account-sidebar-divider account-sidebar-divider--desktop" />

      {/* Sign Out Button (Desktop sidebar; mobile renders below preferences before Danger Zone) */}
      <button
        type="button"
        className="account-sidebar-signout account-sidebar-signout--desktop"
        onClick={onSignOut}
        disabled={signingOut}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
        <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
      </button>
    </aside>
  )
}
