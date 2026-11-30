import { useRef, useEffect, useState } from 'react'

export default function DeleteAccountDialog({
  isOpen,
  loading = false,
  onConfirm,
  onCancel,
}) {
  const [typedConfirmation, setTypedConfirmation] = useState('')
  const cancelBtnRef = useRef(null)

  useEffect(() => {
    if (isOpen) {
      setTypedConfirmation('')
      cancelBtnRef.current?.focus()
      const handleKeyDown = (e) => {
        if (e.key === 'Escape' && !loading) {
          onCancel()
        }
      }
      window.addEventListener('keydown', handleKeyDown)
      return () => window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, loading, onCancel])

  if (!isOpen) return null

  const canConfirm = typedConfirmation.trim() === 'DELETE' && !loading

  return (
    <div
      className="confirm-dialog-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel()
      }}
    >
      <div
        className="confirm-dialog-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-dialog-title"
        aria-describedby="delete-dialog-desc"
      >
        <h4 id="delete-dialog-title" className="confirm-dialog-title" style={{ color: '#F87171' }}>
          Delete Account Permanently?
        </h4>
        <p id="delete-dialog-desc" className="confirm-dialog-desc">
          This action <strong>cannot be undone</strong>. Your gamer profile, saved library, wishlist,
          Telegram connection, and notification settings will be permanently erased immediately.
        </p>

        <div style={{ margin: '16px 0' }}>
          <label
            htmlFor="delete-confirm-input"
            style={{ display: 'block', fontSize: '0.85rem', color: '#cbd5e1', marginBottom: '8px' }}
          >
            Please type <strong>DELETE</strong> to confirm:
          </label>
          <input
            id="delete-confirm-input"
            type="text"
            className="lr-input"
            style={{
              width: '100%',
              borderColor: typedConfirmation === 'DELETE' ? '#ef4444' : undefined,
            }}
            placeholder="DELETE"
            value={typedConfirmation}
            onChange={(e) => setTypedConfirmation(e.target.value)}
            disabled={loading}
            autoComplete="off"
            autoCapitalize="characters"
          />
        </div>

        <div className="confirm-dialog-actions">
          <button
            type="button"
            ref={cancelBtnRef}
            className="lr-button lr-button--ghost"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="button"
            className="lr-button confirm-btn--destructive"
            onClick={onConfirm}
            disabled={!canConfirm}
            style={{
              opacity: canConfirm ? 1 : 0.5,
              cursor: canConfirm ? 'pointer' : 'not-allowed',
            }}
          >
            {loading ? 'Deleting account...' : 'Permanently Delete'}
          </button>
        </div>
      </div>
    </div>
  )
}
