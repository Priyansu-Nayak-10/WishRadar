import { useRef, useState } from 'react'
import useModalAccessibility from '../../hooks/useModalAccessibility.js'

export default function DeleteAccountDialog({
  isOpen,
  mode = 'account',
  loading = false,
  onConfirm,
  onCancel,
}) {
  const [typedConfirmation, setTypedConfirmation] = useState('')
  const [prevOpen, setPrevOpen] = useState(isOpen)
  const dialogRef = useRef(null)
  const cancelBtnRef = useRef(null)

  useModalAccessibility({
    isOpen,
    dialogRef,
    initialFocusRef: cancelBtnRef,
    onEscape: onCancel,
    canCloseOnEscape: !loading,
  })

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen)
    if (isOpen) {
      setTypedConfirmation('')
    }
  }

  if (!isOpen) return null

  const canConfirm = typedConfirmation.trim() === 'DELETE' && !loading
  const isDataOnly = mode === 'data'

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
        tabIndex="-1"
        ref={dialogRef}
      >
        <h4 id="delete-dialog-title" className="confirm-dialog-title confirm-dialog-title--danger">
          {isDataOnly ? 'Delete All Your Data?' : 'Delete Account Permanently?'}
        </h4>
        <p id="delete-dialog-desc" className="confirm-dialog-desc">
          {isDataOnly ? (
            <>
              This action <strong>cannot be undone</strong>. Your gamer profile, saved library,
              wishlist, Telegram connection, and notification settings will be erased, while your
              login account stays active so you can start fresh.
            </>
          ) : (
            <>
              This action <strong>cannot be undone</strong>. Your gamer profile, saved library,
              wishlist, Telegram connection, and notification settings will be permanently erased
              immediately.
            </>
          )}
        </p>

        <div className="delete-dialog-input-wrap">
          <label htmlFor="delete-confirm-input" className="delete-dialog-label">
            Please type <strong>DELETE</strong> to confirm:
          </label>
          <input
            id="delete-confirm-input"
            type="text"
            className={`lr-input delete-dialog-input ${typedConfirmation === 'DELETE' ? 'is-confirmed' : ''}`}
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
            {loading
              ? isDataOnly
                ? 'Deleting data...'
                : 'Deleting account...'
              : isDataOnly
                ? 'Delete My Data'
                : 'Permanently Delete'}
          </button>
        </div>
      </div>
    </div>
  )
}
