import { useState, useEffect } from 'react'

const GAME_OPTIONS = [
  { value: 'all', label: 'All free games' },
  { value: 'wishlist', label: 'Wishlist only' },
  { value: 'platform', label: 'Selected platforms' },
]

const ENDING_HOURS = [1, 3, 6, 12, 24]
const PLATFORMS = ['Epic', 'Steam', 'GOG', 'itch.io', 'PlayStation', 'Xbox', 'Other']

export default function AlertPreferences({
  initialEnabled = true,
  initialMode = 'all',
  initialPlatforms = [],
  initialEndingHours = 6,
  onSave,
  saving = false,
  loading = false,
}) {
  const [enabled, setEnabled] = useState(initialEnabled)
  const [mode, setMode] = useState(initialMode)
  const [platforms, setPlatforms] = useState(initialPlatforms)
  const [endingHours, setEndingHours] = useState(initialEndingHours)

  useEffect(() => {
    setEnabled(initialEnabled)
    setMode(initialMode)
    setPlatforms(initialPlatforms)
    setEndingHours(initialEndingHours)
  }, [initialEnabled, initialMode, initialPlatforms, initialEndingHours])

  const isDirty =
    enabled !== initialEnabled ||
    mode !== initialMode ||
    endingHours !== initialEndingHours ||
    JSON.stringify(platforms.slice().sort()) !== JSON.stringify(initialPlatforms.slice().sort())

  const handleDiscard = () => {
    setEnabled(initialEnabled)
    setMode(initialMode)
    setPlatforms(initialPlatforms)
    setEndingHours(initialEndingHours)
  }

  const togglePlatform = (p) => {
    setPlatforms((prev) =>
      prev.includes(p) ? prev.filter((item) => item !== p) : [...prev, p]
    )
  }

  const handleSave = () => {
    if (mode === 'platform' && platforms.length === 0) return
    onSave({
      enabled,
      mode,
      platforms: mode === 'platform' ? platforms : [],
      endingHours,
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
              disabled={saving || (mode === 'platform' && platforms.length === 0)}
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
