import Avatar from '../Avatar.jsx'
import { getAvatar } from '../../data/avatars.js'

export default function AccountSidebar({
  email,
  displayName,
  avatarId,
  isAdmin = false,
  libraryCount = 0,
  wishlistCount = 0,
  telegramConnection = null,
  onSignOut,
  signingOut = false,
  onNavigate,
}) {
  const avatar = getAvatar(avatarId)

  return (
    <aside
      className="account-sidebar-card"
      style={{ '--avatar-accent': avatar.accent }}
    >
      <div className="account-sidebar-ambient" aria-hidden="true" />
      <div className="account-sidebar-profile">
        <div className="account-sidebar-avatar-wrap">
          <Avatar avatarId={avatarId} size={96} />
        </div>
        <h2 className="account-sidebar-name">{displayName}</h2>
        <div className="account-sidebar-badges">
          <span className="account-sidebar-badge">{avatar.label}</span>
          {isAdmin && (
            <span className="account-sidebar-badge account-sidebar-badge--admin" data-testid="admin-badge">
              Admin
            </span>
          )}
        </div>
        <div className="account-sidebar-email-row">
          <span className="account-sidebar-email">{email}</span>
          {email && (
            <span className="account-verified-badge" title="Verified Email" aria-label="Verified Email">
              ✓
            </span>
          )}
        </div>
      </div>

      <div className="account-sidebar-divider" />

      {/* Library & Wishlist Quick Stats */}
      <div className="account-sidebar-stats">
        <button
          type="button"
          className="account-stat-box"
          onClick={() => onNavigate?.('library')}
        >
          <div className="account-stat-top">
            <svg className="account-stat-icon account-stat-icon--claimed" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 11.25v8.25a1.5 1.5 0 01-1.5 1.5H5.25a1.5 1.5 0 01-1.5-1.5v-8.25M12 4.875A2.625 2.625 0 109.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1114.625 7.5H12m0 0V21m-8.625-9.75h18c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
            </svg>
            <span className="stat-number">{libraryCount}</span>
          </div>
          <span className="stat-label">Claimed Games</span>
        </button>
        <button
          type="button"
          className="account-stat-box"
          onClick={() => onNavigate?.('wishlist')}
        >
          <div className="account-stat-top">
            <svg className="account-stat-icon account-stat-icon--wishlist" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
            </svg>
            <span className="stat-number">{wishlistCount}</span>
          </div>
          <span className="stat-label">Wishlisted</span>
        </button>
      </div>

      <a href="#telegram-card" className={`account-sidebar-tg ${telegramConnection && telegramConnection.active !== false ? 'is-connected' : telegramConnection ? 'is-paused' : ''}`}>
        <span className={`account-sidebar-tg-dot ${telegramConnection && telegramConnection.active !== false ? 'live-dot--green' : telegramConnection ? 'live-dot--amber' : ''}`} aria-hidden="true" />
        <span className="account-sidebar-tg-text">
          {!telegramConnection
            ? 'Telegram Disconnected'
            : telegramConnection.active === false
              ? 'Telegram Paused'
              : 'Telegram Active'}
        </span>
      </a>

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
