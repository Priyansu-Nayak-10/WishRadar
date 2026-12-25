import { useState } from 'react'
import {
  DEFAULT_ALERT_TIMEZONE,
  DEFAULT_QUIET_END,
  DEFAULT_QUIET_START,
  DIGEST_MODES,
  WEEKDAY_OPTIONS,
  normalizeTimeHHMM,
  validateAlertPreferences,
} from '../../lib/alertPreferencesHelpers.js'

const GAME_OPTIONS = [
  { value: 'all', label: 'All free games' },
  { value: 'wishlist', label: 'Wishlist only' },
  { value: 'platform', label: 'Selected platforms' },
]

const ENDING_HOURS = [1, 3, 6, 12, 24]
const PLATFORMS = ['Epic', 'Steam', 'GOG', 'itch.io', 'PlayStation', 'Xbox', 'Other']
const DIGEST_LABELS = { off: 'Off', daily: 'Daily', weekly: 'Weekly' }
const HOURS_LIST = Array.from({ length: 24 }, (_, i) => i)

export default function AlertPreferences({
  initialEnabled = true,
  initialMode = 'all',
  initialPlatforms = [],
  initialEndingHours = 6,
  initialTimezone = DEFAULT_ALERT_TIMEZONE,
  initialQuietEnabled = false,
  initialQuietStart = DEFAULT_QUIET_START,
  initialQuietEnd = DEFAULT_QUIET_END,
  initialDigestMode = 'off',
  initialDigestHour = 9,
  initialDigestWeekday = 1,
  onSave,
  saving = false,
  loading = false,
}) {
  const normInitTz = (initialTimezone || DEFAULT_ALERT_TIMEZONE).trim() || DEFAULT_ALERT_TIMEZONE
  const normInitQuietStart = normalizeTimeHHMM(initialQuietStart || '') || DEFAULT_QUIET_START
  const normInitQuietEnd = normalizeTimeHHMM(initialQuietEnd || '') || DEFAULT_QUIET_END
  const normInitDigestMode = DIGEST_MODES.includes(initialDigestMode) ? initialDigestMode : 'off'
  const normInitDigestHour = Number.isInteger(Number(initialDigestHour)) ? Number(initialDigestHour) : 9
  const normInitDigestWeekday = Number.isInteger(Number(initialDigestWeekday)) ? Number(initialDigestWeekday) : 1

  const [enabled, setEnabled] = useState(initialEnabled)
  const [mode, setMode] = useState(initialMode)
  const [platforms, setPlatforms] = useState(initialPlatforms)
  const [endingHours, setEndingHours] = useState(initialEndingHours)
  const [timezone, setTimezone] = useState(normInitTz)
  const [quietEnabled, setQuietEnabled] = useState(Boolean(initialQuietEnabled))
  const [quietStart, setQuietStart] = useState(normInitQuietStart)
  const [quietEnd, setQuietEnd] = useState(normInitQuietEnd)
  const [digestMode, setDigestMode] = useState(normInitDigestMode)
  const [digestHour, setDigestHour] = useState(normInitDigestHour)
  const [digestWeekday, setDigestWeekday] = useState(normInitDigestWeekday)

  const initKey = JSON.stringify([
    initialEnabled,
    initialMode,
    initialPlatforms,
    initialEndingHours,
    normInitTz,
    Boolean(initialQuietEnabled),
    normInitQuietStart,
    normInitQuietEnd,
    normInitDigestMode,
    normInitDigestHour,
    normInitDigestWeekday,
  ])
  const [prevInitKey, setPrevInitKey] = useState(initKey)
  if (prevInitKey !== initKey) {
    setPrevInitKey(initKey)
    setEnabled(initialEnabled)
    setMode(initialMode)
    setPlatforms(initialPlatforms)
    setEndingHours(initialEndingHours)
    setTimezone(normInitTz)
    setQuietEnabled(Boolean(initialQuietEnabled))
    setQuietStart(normInitQuietStart)
    setQuietEnd(normInitQuietEnd)
    setDigestMode(normInitDigestMode)
    setDigestHour(normInitDigestHour)
    setDigestWeekday(normInitDigestWeekday)
  }

  const validationErrors = validateAlertPreferences({
    mode,
    platforms,
    timezone,
    quietEnabled,
    quietStart,
    quietEnd,
    digestMode,
    digestHour,
    digestWeekday,
  })
  const hasErrors = Object.keys(validationErrors).length > 0

  const isDirty =
    enabled !== initialEnabled ||
    mode !== initialMode ||
    endingHours !== initialEndingHours ||
    timezone.trim() !== normInitTz ||
    Boolean(quietEnabled) !== Boolean(initialQuietEnabled) ||
    quietStart !== normInitQuietStart ||
    quietEnd !== normInitQuietEnd ||
    digestMode !== normInitDigestMode ||
    Number(digestHour) !== normInitDigestHour ||
    Number(digestWeekday) !== normInitDigestWeekday ||
    JSON.stringify(platforms.slice().sort()) !== JSON.stringify(initialPlatforms.slice().sort())

  const handleDiscard = () => {
    setEnabled(initialEnabled)
    setMode(initialMode)
    setPlatforms(initialPlatforms)
    setEndingHours(initialEndingHours)
    setTimezone(normInitTz)
    setQuietEnabled(Boolean(initialQuietEnabled))
    setQuietStart(normInitQuietStart)
    setQuietEnd(normInitQuietEnd)
    setDigestMode(normInitDigestMode)
    setDigestHour(normInitDigestHour)
    setDigestWeekday(normInitDigestWeekday)
  }

  const togglePlatform = (p) => {
    setPlatforms((prev) =>
      prev.includes(p) ? prev.filter((item) => item !== p) : [...prev, p]
    )
  }

  const handleSave = () => {
    if (hasErrors) return
    onSave({
      enabled,
      mode,
      platforms: mode === 'platform' ? platforms : [],
      endingHours,
      timezone: timezone.trim() || DEFAULT_ALERT_TIMEZONE,
      quietEnabled,
      quietStart,
      quietEnd,
      digestMode,
      digestHour: Number(digestHour),
      digestWeekday: Number(digestWeekday),
    })
  }

  return (
    <div className="account-card" id="alerts-card">
      <div className="account-card__header">
        <div>
          <h3>Alert Preferences</h3>
          <p className="account-card__subhead">Customize what notifications you receive</p>
        </div>
      </div>

      <div className="alert-prefs__body">
        {/* Toggle Switch */}
        <div className="alert-switch-row">
          <div>
            <strong className="alert-switch-title">Enable deal &amp; giveaway alerts</strong>
            <span className="alert-switch-desc">Receive notifications according to your filter preferences</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            className={`alert-switch ${enabled ? 'is-checked' : ''}`}
            onClick={() => setEnabled((prev) => !prev)}
            disabled={loading || saving}
          >
            <span className="alert-switch-thumb" />
          </button>
        </div>

        {/* Content options when enabled */}
        <div className={`alert-prefs-options ${!enabled ? 'is-disabled' : ''}`}>
          {/* Which free games (Chips) */}
          <div className="form-field">
            <span className="form-field-label">Which free games?</span>
            <div className="alert-chips-group" role="radiogroup" aria-label="Which free games">
              {GAME_OPTIONS.map((opt) => {
                const isSelected = mode === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`alert-chip ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setMode(opt.value)}
                    disabled={!enabled || loading || saving}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Selected platforms list if mode === 'platform' */}
          {mode === 'platform' && (
            <div className="platform-filter-section">
              <span className="form-field-label">Select platforms:</span>
              <div className="platform-chips-row">
                {PLATFORMS.map((plat) => {
                  const isChecked = platforms.includes(plat)
                  return (
                    <button
                      key={plat}
                      type="button"
                      className={`platform-pill ${isChecked ? 'is-active' : ''}`}
                      onClick={() => togglePlatform(plat)}
                      disabled={!enabled || loading || saving}
                      aria-pressed={isChecked}
                    >
                      {plat}
                    </button>
                  )
                })}
              </div>
              {platforms.length === 0 && (
                <p className="profile-field-error">Please select at least one platform.</p>
              )}
            </div>
          )}

          {/* End reminder segmented control */}
          <div className="form-field">
            <span className="form-field-label">End reminder</span>
            <div className="segmented-control" role="group" aria-label="End reminder duration">
              {ENDING_HOURS.map((hours) => {
                const isSelected = endingHours === hours
                return (
                  <button
                    key={hours}
                    type="button"
                    className={`segmented-item ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setEndingHours(hours)}
                    disabled={!enabled || loading || saving}
                    aria-pressed={isSelected}
                  >
                    {hours}h
                  </button>
                )
              })}
            </div>
            <span className="form-field-hint">Hours before a free giveaway expires</span>
          </div>

          {/* Timezone */}
          <div className="form-field">
            <label className="form-field-label" htmlFor="alert-timezone-input">
              Timezone (IANA)
            </label>
            <input
              id="alert-timezone-input"
              type="text"
              className="profile-input"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder={DEFAULT_ALERT_TIMEZONE}
              disabled={!enabled || loading || saving}
            />
            {validationErrors.timezone && (
              <p className="profile-field-error">{validationErrors.timezone}</p>
            )}
          </div>

          {/* Quiet Hours */}
          <div className="form-field">
            <div className="alert-switch-row">
              <div>
                <strong className="alert-switch-title">Quiet hours</strong>
                <span className="alert-switch-desc">Pause Telegram alerts during your sleep window</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Enable quiet hours"
                aria-checked={quietEnabled}
                className={`alert-switch ${quietEnabled ? 'is-checked' : ''}`}
                onClick={() => {
                  setQuietEnabled((prev) => {
                    const next = !prev
                    if (next && !quietStart) setQuietStart(DEFAULT_QUIET_START)
                    if (next && !quietEnd) setQuietEnd(DEFAULT_QUIET_END)
                    return next
                  })
                }}
                disabled={!enabled || loading || saving}
              >
                <span className="alert-switch-thumb" />
              </button>
            </div>
            {quietEnabled && (
              <div className="platform-chips-row" style={{ marginTop: 8, gap: 12 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span className="form-field-hint">From</span>
                  <input
                    type="time"
                    className="profile-input"
                    aria-label="Quiet hours start"
                    value={quietStart}
                    onChange={(e) => setQuietStart(e.target.value)}
                    disabled={!enabled || loading || saving}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span className="form-field-hint">To</span>
                  <input
                    type="time"
                    className="profile-input"
                    aria-label="Quiet hours end"
                    value={quietEnd}
                    onChange={(e) => setQuietEnd(e.target.value)}
                    disabled={!enabled || loading || saving}
                  />
                </label>
              </div>
            )}
            {validationErrors.quiet && (
              <p className="profile-field-error">{validationErrors.quiet}</p>
            )}
          </div>

          {/* Digest Schedule */}
          <div className="form-field">
            <span className="form-field-label">Telegram digest summary</span>
            <div className="alert-chips-group" role="radiogroup" aria-label="Digest frequency">
              {DIGEST_MODES.map((dm) => {
                const isSelected = digestMode === dm
                return (
                  <button
                    key={dm}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`alert-chip ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setDigestMode(dm)}
                    disabled={!enabled || loading || saving}
                  >
                    {DIGEST_LABELS[dm]}
                  </button>
                )
              })}
            </div>
            {digestMode !== 'off' && (
              <div className="platform-chips-row" style={{ marginTop: 8, gap: 12 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span className="form-field-hint">Hour (local)</span>
                  <select
                    className="profile-input"
                    aria-label="Digest hour"
                    value={digestHour}
                    onChange={(e) => setDigestHour(Number(e.target.value))}
                    disabled={!enabled || loading || saving}
                  >
                    {HOURS_LIST.map((h) => (
                      <option key={h} value={h}>
                        {`${String(h).padStart(2, '0')}:00`}
                      </option>
                    ))}
                  </select>
                </label>
                {digestMode === 'weekly' && (
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span className="form-field-hint">Day</span>
                    <select
                      className="profile-input"
                      aria-label="Digest weekday"
                      value={digestWeekday}
                      onChange={(e) => setDigestWeekday(Number(e.target.value))}
                      disabled={!enabled || loading || saving}
                    >
                      {WEEKDAY_OPTIONS.map((wd) => (
                        <option key={wd.value} value={wd.value}>
                          {wd.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
            {validationErrors.digest && (
              <p className="profile-field-error">{validationErrors.digest}</p>
            )}
          </div>
        </div>

        {/* Save / Discard Actions */}
        {isDirty && (
          <div className="profile-actions-bar">
            <button
              type="button"
              className="lr-button lr-button--ghost"
              onClick={handleDiscard}
              disabled={saving}
            >
              Discard
            </button>
            <button
              type="button"
              className="lr-button lr-button--primary"
              onClick={handleSave}
              disabled={saving || hasErrors}
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
