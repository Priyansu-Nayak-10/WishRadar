import { useEffect, useRef, useState } from 'react'
import { hasSupabaseConfig, supabase } from '../lib/supabase.js'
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
import SecurityCard from '../components/account/SecurityCard.jsx'
import TelegramCard from '../components/account/TelegramCard.jsx'
import AlertPreferences from '../components/account/AlertPreferences.jsx'
import DeleteAccountDialog from '../components/account/DeleteAccountDialog.jsx'
import {
  getDataResetErrorMessage,
  getDeletionErrorMessage,
} from '../lib/accountDeletionHelpers.js'
import {
  buildNotificationSettingsPayload,
  DEFAULT_ALERT_TIMEZONE,
  DEFAULT_QUIET_END,
  DEFAULT_QUIET_START,
  normalizeTimeHHMM,
} from '../lib/alertPreferencesHelpers.js'
import '../styles/accountPage.css'

export default function Account({
  session,
  onSignOut,
  onResetUserData,
  libraryCount = 0,
  wishlistCount = 0,
  onNavigate,
  onProfileUpdated,
  onShowToast,
}) {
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

  // Admin status state
  const [isAdmin, setIsAdmin] = useState(false)
  const hasStoredSettingsRef = useRef(false)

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
  const [alertTimezone, setAlertTimezone] = useState(DEFAULT_ALERT_TIMEZONE)
  const [quietEnabled, setQuietEnabled] = useState(false)
  const [quietStart, setQuietStart] = useState(DEFAULT_QUIET_START)
  const [quietEnd, setQuietEnd] = useState(DEFAULT_QUIET_END)
  const [digestMode, setDigestMode] = useState('off')
  const [digestHour, setDigestHour] = useState(9)
  const [digestWeekday, setDigestWeekday] = useState(1)
  const [settingsLoading, setSettingsLoading] = useState(Boolean(session && supabase))
  const [preferencesSaving, setPreferencesSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [reloadTrigger, setReloadTrigger] = useState(0)

  // Account / data deletion state
  const [deleteDialogMode, setDeleteDialogMode] = useState(null) // null | 'data' | 'account'
  const [deletingAction, setDeletingAction] = useState(null) // null | 'data' | 'account'
  const [activeSection, setActiveSection] = useState('profile-card')
  const deletingAccount = deletingAction === 'account'
  const deletingData = deletingAction === 'data'

  useEffect(() => {
    if (!session || typeof window === 'undefined') return undefined
    const sectionIds = ['profile-card', 'security-card', 'telegram-card', 'alerts-card', 'danger-card']
    const elements = sectionIds.map((id) => document.getElementById(id)).filter(Boolean)
    if (elements.length === 0) return undefined

    if (typeof window.IntersectionObserver === 'function') {
      const observer = new window.IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
          if (visible[0]?.target?.id) {
            setActiveSection(visible[0].target.id)
          }
        },
        { rootMargin: '-18% 0px -62% 0px', threshold: 0.01 }
      )
      elements.forEach((el) => observer.observe(el))
      return () => observer.disconnect()
    }

    const onScroll = () => {
      let current = sectionIds[0]
      for (const el of elements) {
        if (el.getBoundingClientRect().top <= 160) {
          current = el.id
        }
      }
      setActiveSection(current)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [session])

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

  const onProfileUpdatedRef = useRef(onProfileUpdated)
  useEffect(() => {
    onProfileUpdatedRef.current = onProfileUpdated
  }, [onProfileUpdated])

  const accountSessionKey = `${session?.user?.id || ''}|${reloadTrigger}`
  const [prevAccountSessionKey, setPrevAccountSessionKey] = useState(accountSessionKey)
  if (prevAccountSessionKey !== accountSessionKey) {
    setPrevAccountSessionKey(accountSessionKey)
    if (!session || !supabase) {
      setProfileLoading(false)
      setSettingsLoading(false)
      setTelegramLoading(false)
      setIsAdmin(false)
    } else {
      setProfileLoading(true)
      setSettingsLoading(true)
      setTelegramLoading(true)
      setIsAdmin(false)
    }
  }

  // Load Profile from DB
  useEffect(() => {
    if (!session || !supabase) {
      return
    }
    let cancelled = false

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
          onProfileUpdatedRef.current?.(loaded)
        } else {
          // No profile row yet, create default
          const defaultProf = {
            displayName: getDefaultDisplayName(session.user),
            avatarId: DEFAULT_AVATAR_ID,
          }
          setProfile(defaultProf)
          setCachedProfile(defaultProf, session.user.id)
          onProfileUpdatedRef.current?.(defaultProf)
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

  // Load admin status (used to disable full account deletion in UI; Edge Function enforces server-side)
  useEffect(() => {
    if (!session || !supabase) {
      return undefined
    }
    let cancelled = false
    supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        const adminFlag = !error && Boolean(data)
        setIsAdmin(adminFlag)
        if (adminFlag && !hasStoredSettingsRef.current) {
          setAlertEnabled(false)
        }
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false)
      })

    return () => {
      cancelled = true
    }
  }, [session, reloadTrigger])

  // Load Notification Settings
  useEffect(() => {
    hasStoredSettingsRef.current = false
    if (!session || !supabase) {
      return
    }
    let cancelled = false

    supabase
      .from('notification_settings')
      .select(
        'enabled, mode, platforms, ending_hours, timezone, quiet_enabled, quiet_start, quiet_end, digest_mode, digest_hour, digest_weekday'
      )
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
          hasStoredSettingsRef.current = true
          setAlertEnabled(data.enabled)
          setAlertMode(data.mode)
          setAlertPlatforms(Array.isArray(data.platforms) ? data.platforms : [])
          setEndingHours(data.ending_hours || 6)
          setAlertTimezone(data.timezone || DEFAULT_ALERT_TIMEZONE)
          setQuietEnabled(Boolean(data.quiet_enabled))
          setQuietStart(normalizeTimeHHMM(data.quiet_start || '') || DEFAULT_QUIET_START)
          setQuietEnd(normalizeTimeHHMM(data.quiet_end || '') || DEFAULT_QUIET_END)
          setDigestMode(data.digest_mode || 'off')
          setDigestHour(Number.isInteger(Number(data.digest_hour)) ? Number(data.digest_hour) : 9)
          setDigestWeekday(
            Number.isInteger(Number(data.digest_weekday)) ? Number(data.digest_weekday) : 1
          )
        }
      })

    return () => {
      cancelled = true
    }
  }, [session, reloadTrigger])

  // Load Telegram Status
  useEffect(() => {
    if (!session || !supabase) {
      return
    }
    let cancelled = false

    supabase
      .from('telegram_connections')
      .select('connected_at, active, inactive_reason, telegram_bot')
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

  // Poll Telegram connection status briefly while a link code is pending
  useEffect(() => {
    if (!session || !supabase || !telegramLink) return
    if (telegramConnection && telegramConnection.active !== false) return

    let cancelled = false
    const deadline = Date.now() + 15 * 60 * 1000
    const interval = setInterval(async () => {
      if (cancelled || Date.now() > deadline) {
        clearInterval(interval)
        return
      }
      if (typeof document !== 'undefined' && document.hidden) return
      const { data, error } = await supabase
        .from('telegram_connections')
        .select('connected_at, active, inactive_reason, telegram_bot')
        .eq('user_id', session.user.id)
        .maybeSingle()
      if (cancelled || error || !data || data.active === false) return
      setTelegramConnection(data)
      setTelegramLink('')
      showToast('Telegram connected!', 'success')
      clearInterval(interval)
    }, 3000)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [session, telegramLink, telegramConnection])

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

      // Keep Supabase Auth display name in sync with website profile display name
      if (typeof supabase.auth?.updateUser === 'function') {
        const { error: authUpdateErr } = await supabase.auth.updateUser({
          data: { display_name: displayName, full_name: displayName },
        })
        if (authUpdateErr) {
          console.warn('Auth display name sync warning:', authUpdateErr.message)
        }
      }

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
    // Pre-open blank tab synchronously in the click gesture so browsers do not block the popup
    const popup = typeof window !== 'undefined' && typeof window.open === 'function'
      ? window.open('about:blank', '_blank')
      : null
    if (popup) {
      try {
        popup.opener = null
      } catch {
        // ignore cross-origin/readonly opener
      }
    }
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

      let resolvedAdmin = isAdmin
      try {
        const { data: adminRow, error: adminErr } = await supabase
          .from('admin_users')
          .select('user_id')
          .eq('user_id', session.user.id)
          .maybeSingle()
        if (!adminErr) {
          resolvedAdmin = Boolean(adminRow)
        }
      } catch {
        resolvedAdmin = isAdmin
      }

      const url = botUrl(code, undefined, { isAdmin: resolvedAdmin })
      setTelegramLink(url)

      if (popup && !popup.closed) {
        popup.location.href = url
        showToast('Opening Telegram — press Start to finish connecting.', 'info')
      } else {
        const fallbackWin = typeof window !== 'undefined' && typeof window.open === 'function'
          ? window.open(url, '_blank', 'noopener,noreferrer')
          : null
        if (fallbackWin) {
          showToast('Opening Telegram — press Start to finish connecting.', 'info')
        } else {
          showToast('Telegram link ready — tap Open Telegram below.', 'info')
        }
      }
    } catch (err) {
      if (popup && !popup.closed) {
        try {
          popup.close()
        } catch {
          // ignore
        }
      }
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
  async function handleSaveAlertPreferences({
    enabled,
    mode: nextMode,
    platforms: nextPlats,
    endingHours: nextHours,
    timezone: nextTimezone,
    quietEnabled: nextQuietEnabled,
    quietStart: nextQuietStart,
    quietEnd: nextQuietEnd,
    digestMode: nextDigestMode,
    digestHour: nextDigestHour,
    digestWeekday: nextDigestWeekday,
  }) {
    if (!session || !supabase) return
    setPreferencesSaving(true)
    try {
      const payload = buildNotificationSettingsPayload({
        userId: session.user.id,
        enabled,
        mode: nextMode,
        platforms: nextPlats,
        endingHours: nextHours,
        existingTimezone: alertTimezone,
        timezone: nextTimezone,
        quietEnabled: nextQuietEnabled,
        quietStart: nextQuietStart,
        quietEnd: nextQuietEnd,
        digestMode: nextDigestMode,
        digestHour: nextDigestHour,
        digestWeekday: nextDigestWeekday,
      })
      const { error } = await supabase.from('notification_settings').upsert(
        payload,
        { onConflict: 'user_id' }
      )
      if (error) throw error

      setAlertEnabled(payload.enabled)
      setAlertMode(payload.mode)
      setAlertPlatforms(payload.platforms)
      setEndingHours(payload.ending_hours)
      setAlertTimezone(payload.timezone)
      setQuietEnabled(payload.quiet_enabled)
      setQuietStart(payload.quiet_start || DEFAULT_QUIET_START)
      setQuietEnd(payload.quiet_end || DEFAULT_QUIET_END)
      setDigestMode(payload.digest_mode)
      setDigestHour(payload.digest_hour)
      setDigestWeekday(payload.digest_weekday)
      showToast('Alert preferences saved.', 'success')
    } catch (err) {
      showToast(err.message || 'Could not save alert preferences.', 'error')
    } finally {
      setPreferencesSaving(false)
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

  async function handleExportData() {
    if (!session) return
    const savedGames = []
    if (supabase) {
      const pageSize = 1000
      let from = 0
      while (true) {
        const { data, error } = await supabase
          .from('saved_games')
          .select('id, list_type, title, game_data, added_at')
          .eq('user_id', session.user.id)
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1)
        if (error) {
          showToast('Could not export your saved games right now. Please try again.', 'error')
          return
        }
        if (Array.isArray(data) && data.length > 0) {
          savedGames.push(...data)
        }
        if (!Array.isArray(data) || data.length < pageSize) {
          break
        }
        from += pageSize
      }
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      account: { email: session.user.email },
      profile,
      alertPreferences: {
        enabled: alertEnabled,
        mode: alertMode,
        platforms: alertPlatforms,
        endingHours,
        timezone: alertTimezone,
        quietEnabled,
        quietStart,
        quietEnd,
        digestMode,
        digestHour,
        digestWeekday,
      },
      savedGames,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `wishradar-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    showToast('Exported your WishRadar data as JSON!', 'success')
  }

  async function handleDeleteData() {
    if (!supabase || !session) return
    setDeletingAction('data')
    try {
      const { data, error } = await supabase.functions.invoke('delete-account', {
        method: 'POST',
        body: { mode: 'data_only' },
      })
      if (error) throw error
      if (data?.error) throw new Error(data.error)

      if (typeof onResetUserData === 'function') {
        onResetUserData()
      } else {
        clearUserLocalData()
      }

      const freshProfile = {
        displayName: getDefaultDisplayName(session.user),
        avatarId: DEFAULT_AVATAR_ID,
      }
      setProfile(freshProfile)
      setTelegramConnection(null)
      setTelegramLink('')
      setAlertEnabled(true)
      setAlertMode('all')
      setAlertPlatforms([])
      setEndingHours(6)
      setAlertTimezone(DEFAULT_ALERT_TIMEZONE)
      setQuietEnabled(false)
      setQuietStart(DEFAULT_QUIET_START)
      setQuietEnd(DEFAULT_QUIET_END)
      setDigestMode('off')
      setDigestHour(9)
      setDigestWeekday(1)
      setDeleteDialogMode(null)

      if (typeof onShowToast === 'function') {
        onShowToast('Your data was deleted. You can start fresh.')
      } else {
        showToast('Your data was deleted. You can start fresh.', 'success')
      }
    } catch (err) {
      console.error('Data deletion error:', err)
      setDeleteDialogMode(null)
      showToast(getDataResetErrorMessage(err), 'error')
    } finally {
      setDeletingAction(null)
    }
  }

  async function handleDeleteAccount() {
    if (!supabase || !session || isAdmin) return
    setDeletingAction('account')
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
      setDeleteDialogMode(null)
      onNavigate?.('discover')
      if (typeof onShowToast === 'function') {
        onShowToast('Your account was deleted.')
      } else {
        showToast('Your account was deleted.', 'info')
      }
    } catch (err) {
      console.error('Account deletion error:', err)
      setDeleteDialogMode(null)
      showToast(getDeletionErrorMessage(err), 'error')
    } finally {
      setDeletingAction(null)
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
            isAdmin={isAdmin}
            libraryCount={libraryCount}
            wishlistCount={wishlistCount}
            telegramConnection={telegramConnection}
            onSignOut={signOut}
            signingOut={loading}
            onNavigate={onNavigate}
          />

          {/* Right Column: Profile, Telegram, and Alert Preference Cards */}
          <main className="account-main-cards">
            <header className="account-command-header">
              <div>
                <div className="account-kicker">
                  <span className="account-kicker-dot" aria-hidden="true" />
                  <span>COMMAND CENTER</span>
                </div>
                <h2 className="account-page-title">Account &amp; Radar Settings</h2>
              </div>
              <nav aria-label="Settings Sections" className="account-jump-nav">
                {[
                  { id: 'profile-card', label: 'Profile' },
                  { id: 'security-card', label: 'Security' },
                  { id: 'telegram-card', label: 'Telegram' },
                  { id: 'alerts-card', label: 'Alerts' },
                  { id: 'danger-card', label: 'Danger Zone', danger: true },
                ].map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={() => setActiveSection(item.id)}
                    className={`account-jump-pill ${item.danger ? 'account-jump-pill--danger ' : ''}${
                      activeSection === item.id ? 'is-active' : ''
                    }`.trim()}
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </header>
            {/* 1. Gamer Profile Card */}
            <ProfileCard
              email={session.user.email}
              initialDisplayName={profile.displayName}
              initialAvatarId={profile.avatarId}
              onSave={handleSaveProfile}
              saving={profileSaving}
            />

            {/* 2. Security & Password Card */}
            <SecurityCard session={session} onShowToast={showToast} />

            {/* 3. Telegram Integration Card */}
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
              initialTimezone={alertTimezone}
              initialQuietEnabled={quietEnabled}
              initialQuietStart={quietStart}
              initialQuietEnd={quietEnd}
              initialDigestMode={digestMode}
              initialDigestHour={digestHour}
              initialDigestWeekday={digestWeekday}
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

            {/* 5. Danger Zone: Export Data & Self-Serve Reset / Account Deletion Card */}
            <div className="account-card account-card--danger" id="danger-card">
              <div className="account-card__header account-card__header--split">
                <div>
                  <h3>Delete Data or Account</h3>
                  <p className="account-card__subhead">Reset your WishRadar data to start fresh, or permanently erase your entire account</p>
                </div>
                <button
                  type="button"
                  onClick={handleExportData}
                  className="account-export-btn"
                >
                  Export Data (JSON)
                </button>
              </div>
              <div className="account-danger-body">
                <p className="account-danger-text">
                  Once deleted, your profile data, saved games, Telegram alerts, and custom thresholds cannot be recovered.
                </p>
                {isAdmin && (
                  <p className="account-danger-text" data-testid="admin-delete-note">
                    Admin accounts cannot be deleted here. You can still use Delete my data to reset your saved games and alerts.
                  </p>
                )}
                <div className="account-danger-actions">
                  <button
                    type="button"
                    onClick={() => setDeleteDialogMode('data')}
                    disabled={Boolean(deletingAction)}
                    className="account-danger-btn"
                  >
                    {deletingData ? 'Deleting data...' : 'Delete my data'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteDialogMode('account')}
                    disabled={Boolean(deletingAction) || isAdmin}
                    aria-disabled={isAdmin || undefined}
                    className="account-danger-btn"
                  >
                    {deletingAccount ? 'Deleting account...' : 'Delete my account'}
                  </button>
                </div>
              </div>
            </div>
          </main>
        </div>

        <DeleteAccountDialog
          isOpen={Boolean(deleteDialogMode)}
          mode={deleteDialogMode || 'account'}
          loading={Boolean(deletingAction)}
          onConfirm={deleteDialogMode === 'data' ? handleDeleteData : handleDeleteAccount}
          onCancel={() => setDeleteDialogMode(null)}
        />
      </div>
    )
  }

  return null
}
