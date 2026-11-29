import { useRef, useEffect } from 'react'

export default function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  isDestructive = false,
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null)
  const cancelBtnRef = useRef(null)

  useEffect(() => {
    if (isOpen) {
      cancelBtnRef.current?.focus()
      const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
          onCancel()
        }
      }
      window.addEventListener('keydown', handleKeyDown)
      return () => window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onCancel])

  if (!isOpen) return null

  return (
    <div
      className="confirm-dialog-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div
        className="confirm-dialog-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        ref={dialogRef}
      >
        <h4 id="confirm-dialog-title" className="confirm-dialog-title">
          {title}
        </h4>
        <p id="confirm-dialog-desc" className="confirm-dialog-desc">
          {message}
        </p>
        <div className="confirm-dialog-actions">
          <button
            type="button"
            ref={cancelBtnRef}
            className="lr-button lr-button--ghost"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`lr-button ${isDestructive ? 'confirm-btn--destructive' : 'lr-button--primary'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
