import { useState } from 'react'
import { AVATARS, getAvatar } from '../../data/avatars.js'
import Avatar from '../Avatar.jsx'
import { validateDisplayName } from '../../lib/profileValidation.js'

export default function ProfileCard({
  email = '',
  initialDisplayName = '',
  initialAvatarId = 'dealhunter',
  onSave,
  saving = false,
}) {
  const [displayName, setDisplayName] = useState(initialDisplayName)
  const [avatarId, setAvatarId] = useState(initialAvatarId)
  const [prevInitialKey, setPrevInitialKey] = useState(`${initialDisplayName}\0${initialAvatarId}`)
  const [error, setError] = useState(null)
  const [touched, setTouched] = useState(false)

  // Sync if initial props change
  const initialKey = `${initialDisplayName}\0${initialAvatarId}`
  if (prevInitialKey !== initialKey) {
    setPrevInitialKey(initialKey)
    setDisplayName(initialDisplayName)
    setAvatarId(initialAvatarId)
  }

  const selectedAvatar = getAvatar(avatarId)
  const isDirty = displayName !== initialDisplayName || avatarId !== initialAvatarId

  const handleNameChange = (e) => {
    const val = e.target.value
    setDisplayName(val)
    setTouched(true)
    const result = validateDisplayName(val)
    setError(result.valid ? null : result.error)
  }

  const handleDiscard = () => {
    setDisplayName(initialDisplayName)
    setAvatarId(initialAvatarId)
    setError(null)
    setTouched(false)
  }

  const handleSave = () => {
    const result = validateDisplayName(displayName)
    if (!result.valid) {
      setError(result.error)
      setTouched(true)
      return
    }
    setError(null)
    onSave({ displayName: result.value, avatarId })
  }

  return (
    <div className="account-card" id="profile-card">
      <div className="account-card__header">
        <div>
          <h3>Gamer Profile</h3>
          <p className="account-card__subhead">Choose your gamer archetype and display name</p>
        </div>
      </div>

      <div className="profile-edit-section">
        {/* Display Name + Verified Email Grid */}
        <div className="profile-fields-grid">
          <div className="form-field">
            <div className="profile-name-label-row">
              <label htmlFor="display-name-input">Display name</label>
              <span
                className={`name-counter ${displayName.trim().length > 20 ? 'is-overflow' : ''}`}
                aria-live="polite"
              >
                {displayName.trim().length}/20
              </span>
            </div>
            <div className="profile-input-wrapper">
              <input
                id="display-name-input"
                type="text"
                value={displayName}
                maxLength={24}
                onChange={handleNameChange}
                placeholder="e.g. Neo Hunter"
                className={`profile-input ${touched && error ? 'is-invalid' : ''}`}
                aria-invalid={Boolean(touched && error)}
                aria-describedby={touched && error ? 'display-name-error' : undefined}
              />
            </div>
            {touched && error && (
              <p id="display-name-error" className="profile-field-error" role="alert">
                {error}
              </p>
            )}
          </div>

          <div className="form-field">
            <div className="profile-name-label-row">
              <label htmlFor="account-email-readonly">Email address</label>
              <span className="profile-verified-pill">
                <span className="profile-verified-dot" aria-hidden="true" />
                Verified
              </span>
            </div>
            <input
              id="account-email-readonly"
              type="email"
              value={email}
              readOnly
              className="profile-input profile-input--readonly"
            />
          </div>
        </div>

        {/* Selected Avatar Info */}
        <div
          className="selected-avatar-preview"
          style={{ '--avatar-accent': selectedAvatar.accent }}
        >
          <div className="selected-avatar-ring">
            <Avatar avatarId={avatarId} size={56} />
          </div>
          <div className="selected-avatar-text">
            <div className="selected-avatar-heading">
              <strong>{selectedAvatar.label}</strong>
              <span className="preview-badge">Preview</span>
            </div>
            <span>{selectedAvatar.tagline}</span>
          </div>
        </div>

        {/* 13 Avatars Grid */}
        <div
          className="avatar-picker-grid"
          role="radiogroup"
          aria-label="Select gamer avatar"
        >
          {AVATARS.map((avatar) => {
            const isSelected = avatar.id === avatarId
            return (
              <button
                key={avatar.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                tabIndex={isSelected ? 0 : -1}
                className={`avatar-option-btn ${isSelected ? 'is-selected' : ''}`}
                style={{ '--tile-accent': avatar.accent }}
                onClick={() => setAvatarId(avatar.id)}
                title={`${avatar.label} — ${avatar.tagline}`}
              >
                <Avatar avatarId={avatar.id} size={48} />
                <span className="avatar-option-label">{avatar.label}</span>
              </button>
            )
          })}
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
            disabled={saving || Boolean(error)}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      )}
    </div>
  )
}
