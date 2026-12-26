import { useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

function computePasswordStrength(pw) {
  if (!pw) return { score: 0, label: '—', tone: '' }
  let score = 1
  if (pw.length >= 6) score = 2
  if (pw.length >= 8 && (/[A-Z]/.test(pw) || /[0-9]/.test(pw))) score = 3
  if (pw.length >= 10 && /[^A-Za-z0-9]/.test(pw)) score = 4

  const tones = ['weak', 'fair', 'strong', 'very-strong']
  const labels = ['Weak', 'Fair', 'Strong', 'Very Strong']
  return { score, label: labels[score - 1], tone: tones[score - 1] }
}

export default function SecurityCard({ session, onShowToast }) {
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const strength = useMemo(() => computePasswordStrength(newPassword), [newPassword])

  async function handleSubmit(e) {
    e.preventDefault()
    setErrorMsg('')

    if (!newPassword || newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.')
      return
    }
    if (!supabase || !session) return

    setSaving(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error
      setNewPassword('')
      setConfirmPassword('')
      onShowToast?.('Password updated successfully!', 'success')
    } catch (err) {
      const msg = String(err?.message || '')
      if (/reauth|recent|session|expired|token/i.test(msg)) {
        setErrorMsg(
          'For your security, please sign out and sign in again, or use the password reset email to update your password.'
        )
      } else {
        setErrorMsg(msg || 'Could not update password. Please try again.')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="account-card" id="security-card">
      <div className="account-card__header account-card__header--split">
        <div>
          <h3>Security &amp; Password</h3>
          <p className="account-card__subhead">
            Update your password and keep your WishRadar account secure
          </p>
        </div>
        <span className="security-status-badge">
          <span className="security-status-dot" aria-hidden="true" />
          ACCOUNT SECURE
        </span>
      </div>

      <form className="security-form" onSubmit={handleSubmit} noValidate>
        <div className="security-fields-grid">
          <div className="form-field">
            <label htmlFor="security-new-password" className="security-label">
              New password
            </label>
            <div className="security-input-wrap">
              <input
                id="security-new-password"
                type={showNew ? 'text' : 'password'}
                className="profile-input security-input"
                placeholder="At least 6 characters"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value)
                  if (errorMsg) setErrorMsg('')
                }}
                autoComplete="new-password"
                disabled={saving}
              />
              <button
                type="button"
                className="security-toggle-btn"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
              >
                {showNew ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="security-confirm-password" className="security-label">
              Confirm new password
            </label>
            <div className="security-input-wrap">
              <input
                id="security-confirm-password"
                type={showConfirm ? 'text' : 'password'}
                className="profile-input security-input"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value)
                  if (errorMsg) setErrorMsg('')
                }}
                autoComplete="new-password"
                disabled={saving}
              />
              <button
                type="button"
                className="security-toggle-btn"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirm ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <p className="profile-field-error" role="alert">
            {errorMsg}
          </p>
        )}

        <div className="security-footer-row">
          <div className="security-strength">
            <div className="security-strength-bars" aria-hidden="true">
              {[1, 2, 3, 4].map((step) => (
                <span
                  key={step}
                  className={`security-strength-bar ${
                    step <= strength.score ? `is-${strength.tone}` : ''
                  }`}
                />
              ))}
            </div>
            <span className="security-strength-label">
              Password strength: {strength.label}
            </span>
          </div>

          <button
            type="submit"
            className="lr-button lr-button--ghost security-submit-btn"
            disabled={saving}
          >
            {saving ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>

      <div className="security-session-row">
        <div className="security-session-info">
          <span className="security-status-dot" aria-hidden="true" />
          <div>
            <div className="security-session-title">
              Signed in as {session?.user?.email || 'your account'}
            </div>
            <div className="security-session-sub">Active authenticated session</div>
          </div>
        </div>
      </div>
    </div>
  )
}
