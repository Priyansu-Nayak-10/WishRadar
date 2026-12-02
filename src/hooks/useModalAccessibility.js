import { useEffect, useRef } from 'react'

export default function useModalAccessibility({
  isOpen,
  dialogRef,
  initialFocusRef,
  onEscape,
  canCloseOnEscape = true,
}) {
  const onEscapeRef = useRef(onEscape)
  const canCloseOnEscapeRef = useRef(canCloseOnEscape)

  useEffect(() => {
    onEscapeRef.current = onEscape
  }, [onEscape])

  useEffect(() => {
    canCloseOnEscapeRef.current = canCloseOnEscape
  }, [canCloseOnEscape])

  useEffect(() => {
    if (!isOpen) return

    const previousActiveElement = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    initialFocusRef.current?.focus()

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (canCloseOnEscapeRef.current) {
          event.preventDefault()
          onEscapeRef.current?.()
        }
        return
      }

      if (event.key !== 'Tab' || !dialogRef.current) return

      const focusable = [...dialogRef.current.querySelectorAll(
        'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
      )].filter((element) => element.getClientRects().length > 0)

      if (focusable.length === 0) {
        event.preventDefault()
        dialogRef.current.focus()
        return
      }

      const firstElement = focusable[0]
      const lastElement = focusable[focusable.length - 1]
      const focusIsInside = dialogRef.current.contains(document.activeElement)

      if (event.shiftKey && (document.activeElement === firstElement || !focusIsInside)) {
        event.preventDefault()
        lastElement.focus()
      } else if (!event.shiftKey && (document.activeElement === lastElement || !focusIsInside)) {
        event.preventDefault()
        firstElement.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      if (typeof previousActiveElement?.focus === 'function') {
        previousActiveElement.focus({ preventScroll: true })
      }
    }
  }, [dialogRef, initialFocusRef, isOpen])
}
