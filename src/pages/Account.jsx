import { useEffect, useState } from 'react'
import { hasSupabaseConfig, supabase, getAuthRedirectUrl } from '../lib/supabase.js'
import {
  getDefaultDisplayName,
  getCachedProfile,
  setCachedProfile,
  DEFAULT_AVATAR_ID,
} from '../lib/profileValidation.js'
import { clearUserLocalData } from '../lib/clearUserLocalData.js'
import { botUrl } from '../lib/telegramBot.js'
import AccountSidebar from '../components/account/AccountSidebar.jsx'
import ProfileCard from '../components/account/ProfileCard.jsx'
import TelegramCard from '../components/account/TelegramCard.jsx'
import AlertPreferences from '../components/account/AlertPreferences.jsx'
import DeleteAccountDialog from '../components/account/DeleteAccountDialog.jsx'
import { getDeletionErrorMessage } from '../lib/accountDeletionHelpers.js'
import '../styles/accountPage.css'

export default function Account({
  session,
  onSignOut,
  libraryCount = 0,
  wishlistCount = 0,
  onNavigate,
  onProfileUpdated,
  onShowToast,
}) {
  // Auth state for non-signed in
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)

  // Feedback toast / alert
  const [message, setMessage] = useState('')
  const [toastType, setToastType] = useState('info') // info, success, error

  // Profile data state
  const [_profileLoading, setProfileLoading] = useState(Boolean(session && supabase))
  const [profileSaving, setProfileSaving] = useState(false)
  const [profile, setProfile] = useState(() => {
    return (
      getCachedProfile(session?.user?.id) || {
        displayName: session?.user ? getDefaultDisplayName(session.user) : 'Hunter',
        avatarId: DEFAULT_AVATAR_ID,
      }
    )
  })

  // Telegram state
  const [telegramConnection, setTelegramConnection] = useState(null)
  const [telegramLink, setTelegramLink] = useState('')
  const [telegramLoading, setTelegramLoading] = useState(false)
  const [telegramError, setTelegramError] = useState(false)

  // Notification settings state
  const [alertEnabled, setAlertEnabled] = useState(true)
  const [alertMode, setAlertMode] = useState('all')
  const [alertPlatforms, setAlertPlatforms] = useState([])
  const [endingHours, setEndingHours] = useState(6)
  const [settingsLoading, setSettingsLoading] = useState(Boolean(session && supabase))
  const [preferencesSaving, setPreferencesSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [reloadTrigger, setReloadTrigger] = useState(0)

  // Account deletion state
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [deletingAccount, setDeletingAccount] = useState(false)

  const showToast = (msg, type = 'info') => {
    setMessage(msg)
    setToastType(type)
    setTimeout(() => {
      setMessage((cur) => (cur === msg ? '' : cur))
    }, 4500)
  }

  const retryLoadData = () => {
    setLoadError('')
    setTelegramError(false)
    setReloadTrigger((prev) => prev + 1)
  }

  // Load Profile from DB
  useEffect(() => {
    if (!session || !supabase) {
      setProfileLoading(false)
      return
    }
    let cancelled = false
    setProfileLoading(true)

    supabase
      .from('profiles')
      .select('display_name, avatar_id')
      .eq('id', session.user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        setProfileLoading(false)
        if (error) {
          console.warn('Profiles load error:', error.message)
          return
        }
        if (data) {
          const loaded = {
            displayName: data.display_name || getDefaultDisplayName(session.user),
            avatarId: data.avatar_id || DEFAULT_AVATAR_ID,
          }
          setProfile(loaded)
          setCachedProfile(loaded, session.user.id)
          onProfileUpdated?.(loaded)
        } else {
          // No profile row yet, create default
          const defaultProf = {
            displayName: getDefaultDisplayName(session.user),
            avatarId: DEFAULT_AVATAR_ID,
          }
          setProfile(defaultProf)
          setCachedProfile(defaultProf, session.user.id)
          onProfileUpdated?.(defaultProf)
          // Upsert to DB in background
          supabase
            .from('profiles')
            .upsert({
              id: session.user.id,
              display_name: defaultProf.displayName,
              avatar_id: defaultProf.avatarId,
            })
            .then(({ error: createError }) => {
              if (!createError || cancelled) return
              console.error('Profile creation failed:', createError.message)
              showToast('We could not create your profile. Please retry.', 'error')
            })
        }
      })

    return () => {
      cancelled = true
    }
  }, [session, reloadTrigger])

  // Load Notification Settings
  useEffect(() => {
    if (!session || !supabase) {
      setSettingsLoading(false)
      return
    }
    let cancelled = false
    setSettingsLoading(true)

    supabase
      .from('notification_settings')
      .select('enabled, mode, platforms, ending_hours')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        setSettingsLoading(false)
        if (error) {
          setLoadError("Couldn't load your alert settings.")
          return
        }
        if (data) {
          setAlertEnabled(data.enabled)
          setAlertMode(data.mode)
          setAlertPlatforms(Array.isArray(data.platforms) ? data.platforms : [])
          setEndingHours(data.ending_hours || 6)
        }
      })

    return () => {
      cancelled = true
    }
  }, [session, reloadTrigger])

  // Load Telegram Status
  useEffect(() => {
    if (!session || !supabase) {
      setTelegramLoading(false)
      return
    }
    let cancelled = false
    setTelegramLoading(true)

    supabase
      .from('telegram_connections')
      .select('chat_id, username, connected_at')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        setTelegramLoading(false)
        if (error) {
          setTelegramError(true)
          return
        }
        setTelegramError(false)
        setTelegramConnection(data)
      })

    return () => {
      cancelled = true
    }
  }, [session, reloadTrigger])

  // Save Gamer Profile
  async function handleSaveProfile({ displayName, avatarId }) {
    if (!session || !supabase) return
    setProfileSaving(true)
    try {
      const { error } = await supabase
        .from('profiles')
        .upsert(
          {
            id: session.user.id,
            display_name: displayName,
            avatar_id: avatarId,
          },
          { onConflict: 'id' }
        )
      if (error) throw error

      const next = { displayName, avatarId }
      setProfile(next)
      setCachedProfile(next, session.user.id)
      onProfileUpdated?.(next)
      showToast('Profile updated successfully!', 'success')
    } catch (err) {
      showToast(err.message || 'Could not save profile.', 'error')
    } finally {
      setProfileSaving(false)
    }
  }

  // Connect Telegram
  function createCode() {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    return [...bytes]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  }

  async function connectTelegram() {
    if (!session || !supabase) return
    setTelegramLoading(true)
    try {
      const code = createCode()
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
      const { error } = await supabase.from('telegram_link_codes').upsert(
        {
          user_id: session.user.id,
          code,
          expires_at: expiresAt,
          used_at: null,
        },
        { onConflict: 'user_id' }
      )
      if (error) throw error

      let isAdmin = false
      try {
        const { data: adminRow, error: adminErr } = await supabase
          .from('admin_users')
          .select('user_id')
          .eq('user_id', session.user.id)
          .maybeSingle()
        if (!adminErr && adminRow) {
          isAdmin = true
        }
      } catch {
        isAdmin = false
      }

      setTelegramLink(botUrl(code, undefined, { isAdmin }))
      showToast('One-time Telegram link created (expires in 15 min).', 'info')
    } catch (err) {
      showToast(err.message || 'Could not create Telegram link.', 'error')
    } finally {
      setTelegramLoading(false)
    }
  }

  async function disconnectTelegram() {
    if (!session || !supabase) return
    setTelegramLoading(true)
    try {
      const { error } = await supabase
        .from('telegram_connections')
        .delete()
        .eq('user_id', session.user.id)
      if (error) throw error

      setTelegramConnection(null)
      setTelegramLink('')
      showToast('Telegram disconnected.', 'info')
    } catch (err) {
      showToast(err.message || 'Could not disconnect Telegram.', 'error')
    } finally {
      setTelegramLoading(false)
    }
  }

  // Save Alert Preferences
  async function handleSaveAlertPreferences({ enabled, mode: nextMode, platforms: nextPlats, endingHours: nextHours }) {
    if (!session || !supabase) return
    setPreferencesSaving(true)
    try {
      const { error } = await supabase.from('notification_settings').upsert(
        {
          user_id: session.user.id,
          enabled,
          mode: nextMode,
          platforms: nextPlats,
          timezone: 'Asia/Kolkata',
          ending_hours: Number(nextHours),
        },
        { onConflict: 'user_id' }
      )
      if (error) throw error

      setAlertEnabled(enabled)
      setAlertMode(nextMode)
      setAlertPlatforms(nextPlats)
      setEndingHours(nextHours)
      showToast('Alert preferences saved.', 'success')
    } catch (err) {
      showToast(err.message || 'Could not save alert preferences.', 'error')
    } finally {
      setPreferencesSaving(false)
    }
  }

  // Auth Handlers
  async function handleSubmit(event) {
    event.preventDefault()
    setLoading(true)
    setMessage('')
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: getAuthRedirectUrl(),
          },
        })
        if (error) throw error
        setMode('signin')
        setPassword('')
        showToast('Check your email and confirm your account.', 'info')
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error
        setPassword('')
        showToast('Signed in successfully.', 'success')
      }
    } catch (err) {
      showToast(err.message || 'Authentication failed.', 'error')
    } finally {
      setLoading(false)
    }
  }

  async function signOut() {
    setLoading(true)
    clearUserLocalData()
    if (typeof onSignOut === 'function') {
      await onSignOut()
    } else {
      const { error } = await supabase.auth.signOut()
      if (error) showToast(error.message, 'error')
    }
    setLoading(false)
  }

  async function handleDeleteAccount() {
    if (!supabase || !session) return
    setDeletingAccount(true)
    try {
      const { data, error } = await supabase.functions.invoke('delete-account', {
        method: 'POST',
      })
      if (error) throw error
      if (data?.error) throw new Error(data.error)

      clearUserLocalData()
      if (typeof onSignOut === 'function') {
        await onSignOut()
      } else {
        await supabase.auth.signOut()
      }
      setShowDeleteDialog(false)
      onNavigate?.('discover')
      if (typeof onShowToast === 'function') {
        onShowToast('Your account was deleted.')
      } else {
        showToast('Your account was deleted.', 'info')
      }
    } catch (err) {
      console.error('Account deletion error:', err)
      setShowDeleteDialog(false)
      showToast(getDeletionErrorMessage(err), 'error')
    } finally {
      setDeletingAccount(false)
    }
  }

  async function forgotPassword() {
    if (!supabase) return
    const cleanEmail = email.trim()
    if (!cleanEmail) {
      showToast('Enter your email first, then click Forgot password.', 'info')
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: getAuthRedirectUrl(),
      })
      if (error) {
        showToast('Password reset could not be requested. Please try again later.', 'error')
        return
      }
      showToast('If an account exists for this email, password reset instructions will be sent.', 'info')
    } catch {
      showToast('Password reset could not be requested. Please try again later.', 'error')
    } finally {
      setLoading(false)
    }
  }

  async function signInWithGoogle() {
    if (!supabase) return
    setLoading(true)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getAuthRedirectUrl(),
      },
    })
    if (error) {
      setLoading(false)
      showToast(error.message, 'error')
    }
  }

  if (!hasSupabaseConfig || !supabase) {
    return (
      <section className="form-panel collection-section">
        <h2 className="form-heading">Account unavailable</h2>
        <p className="empty-state">Supabase environment variables are not configured.</p>
      </section>
    )
  }

  if (session) {
    return (
      <div className="account-page-container">
        {/* Floating toast notification */}
        {message && (
          <div className={`account-toast account-toast--${toastType}`} role="status">
            <span>{message}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => setMessage('')}
              aria-label="Close notification"
            >
              &times;
            </button>
          </div>
        )}

        {loadError && (
          <div className="form-message account-load-error" role="alert">
            <span>{loadError}</span>
            <button
              type="button"
              className="lr-button lr-button--ghost account-load-error__btn"
              onClick={retryLoadData}
            >
              Retry
            </button>
          </div>
        )}

        {/* 2-Column Responsive Layout */}
        <div className="account-layout-grid">
          {/* Left Column: Sticky Overview Sidebar */}
          <AccountSidebar
            email={session.user.email}
            displayName={profile.displayName}
            avatarId={profile.avatarId}
            libraryCount={libraryCount}
            wishlistCount={wishlistCount}
            onSignOut={signOut}
            signingOut={loading}
            onNavigate={onNavigate}
          />

          {/* Right Column: Profile, Telegram, and Alert Preference Cards */}
          <main className="account-main-cards">
            {/* 1. Gamer Profile Card */}
            <ProfileCard
              initialDisplayName={profile.displayName}
              initialAvatarId={profile.avatarId}
              onSave={handleSaveProfile}
              saving={profileSaving}
            />

            {/* 2. Telegram Integration Card */}
            <TelegramCard
              connection={telegramConnection}
              loading={telegramLoading}
              error={telegramError}
              telegramLink={telegramLink}
              onConnect={connectTelegram}
              onDisconnect={disconnectTelegram}
              onRetry={retryLoadData}
            />

            {/* 3. Alert Preferences Card */}
            <AlertPreferences
              initialEnabled={alertEnabled}
              initialMode={alertMode}
              initialPlatforms={alertPlatforms}
              initialEndingHours={endingHours}
              onSave={handleSaveAlertPreferences}
              saving={preferencesSaving}
              loading={settingsLoading}
            />

            {/* Mobile Sign Out (rendered before Danger Zone on <= 960px) */}
            <div className="account-mobile-signout-wrap">
              <button
                type="button"
                className="account-sidebar-signout"
                onClick={signOut}
                disabled={loading}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span>{loading ? 'Signing out...' : 'Sign out'}</span>
              </button>
            </div>

            {/* 4. Danger Zone: Self-Serve Account Deletion Card */}
            <div className="account-card account-card--danger">
              <div className="account-card__header">
                <div>
                  <h3>Delete Account</h3>
                  <p className="account-card__subhead">Permanently erase your account, game library, wishlist, and alert settings</p>
                </div>
              </div>
              <div className="account-danger-body">
                <p className="account-danger-text">
                  Once deleted, your profile data, saved games, Telegram alerts, and custom thresholds cannot be recovered.
                </p>
                <div>
                  <button
                    type="button"
                    onClick={() => setShowDeleteDialog(true)}
                    disabled={deletingAccount}
                    className="account-danger-btn"
                  >
                    Delete my account
                  </button>
                </div>
              </div>
            </div>
          </main>
        </div>

        <DeleteAccountDialog
          isOpen={showDeleteDialog}
          loading={deletingAccount}
          onConfirm={handleDeleteAccount}
          onCancel={() => setShowDeleteDialog(false)}
        />
      </div>
    )
  }

  // Not signed in: Auth Card
  return (
    <section className="auth-redesign">
      <div className="auth-redesign__art">
        <div className="auth-radar-art" aria-hidden="true" />
        <div className="auth-welcome">
          <span className="lr-section-heading__kicker">WELCOME TO WISHRADAR</span>
          <h1>Track. Discover. <strong>Claim.</strong></h1>
          <div className="auth-feature-list">
            <span><b>01</b> Track Your Progress</span>
            <span><b>02</b> Get Exclusive Deals</span>
            <span><b>03</b> Claim Free Games</span>
          </div>
        </div>
      </div>
      <div className="auth-redesign__card">
        <div className="auth-logo" aria-label="WishRadar">
          <span className="brand-mark" aria-hidden="true">WR</span>
          <strong>Wish<span>Radar</span></strong>
        </div>
        <h2>{mode === 'signup' ? 'Create Account' : 'Welcome Back!'}</h2>
        <div className="auth-mode-tabs" aria-label="Account mode">
          <button
            type="button"
            className={mode === 'signin' ? 'is-active' : ''}
            onClick={() => setMode('signin')}
          >
            Sign in
          </button>
          <button
            type="button"
            className={mode === 'signup' ? 'is-active' : ''}
            onClick={() => setMode('signup')}
          >
            Sign up
          </button>
        </div>

        {message && <p className="form-message" role="status">{message}</p>}

        <form onSubmit={handleSubmit} className="auth-form">
          <label className="form-field">
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              required
            />
          </label>
          <label className="form-field">
            Password
            <div className="password-input-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          {mode === 'signin' && (
            <button
              type="button"
              className="forgot-password-btn"
              onClick={forgotPassword}
              disabled={loading}
            >
              Forgot password?
            </button>
          )}

          <button type="submit" className="form-submit" disabled={loading}>
            {loading ? 'Please wait...' : mode === 'signup' ? 'Create account' : 'Sign in'}
          </button>

          {mode === 'signup' && (
            <p className="auth-terms-note" style={{ fontSize: '0.78rem', color: '#94a3b8', textAlign: 'center', margin: '4px 0 0' }}>
              By creating an account you agree to our{' '}
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#38bdf8', textDecoration: 'underline' }}
              >
                Terms of Service
              </a>{' '}
              and{' '}
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#38bdf8', textDecoration: 'underline' }}
              >
                Privacy Policy
              </a>
              .
            </p>
          )}

          <div className="auth-divider">
            <span>or</span>
          </div>

          <button
            type="button"
            className="google-auth-btn"
            onClick={signInWithGoogle}
            disabled={loading}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            Continue with Google
          </button>

          {mode !== 'signup' && (
            <p className="auth-terms-note" style={{ fontSize: '0.78rem', color: '#94a3b8', textAlign: 'center', margin: '4px 0 0' }}>
              By continuing you agree to the{' '}
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault()
                  onNavigate ? onNavigate('terms') : (window.location.href = '/terms')
                }}
                style={{ color: '#38bdf8', textDecoration: 'underline' }}
              >
                Terms
              </a>{' '}
              and{' '}
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault()
                  onNavigate ? onNavigate('privacy') : (window.location.href = '/privacy')
                }}
                style={{ color: '#38bdf8', textDecoration: 'underline' }}
              >
                Privacy Policy
              </a>.
            </p>
          )}
        </form>
      </div>
    </section>
  )
}
