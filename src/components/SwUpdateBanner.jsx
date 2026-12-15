import { useEffect, useRef, useState } from 'react'
import { isChunkLoadError, shouldTriggerChunkNotice } from '../lib/pwaInstall'

export default function SwUpdateBanner() {
  const [updateReady, setUpdateReady] = useState(false)
  const waitingWorkerRef = useRef(null)
  const chunkTriggeredRef = useRef(false)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const onSwUpdate = (e) => {
      if (e?.detail?.worker) {
        waitingWorkerRef.current = e.detail.worker
      }
      setUpdateReady(true)
    }

    const triggerChunkNoticeOnce = () => {
      if (chunkTriggeredRef.current) return
      chunkTriggeredRef.current = true
      if (shouldTriggerChunkNotice()) {
        setUpdateReady(true)
      }
    }

    const onVitePreloadError = (e) => {
      e?.preventDefault?.()
      triggerChunkNoticeOnce()
    }

    const onUnhandledRejection = (e) => {
      if (isChunkLoadError(e?.reason)) {
        triggerChunkNoticeOnce()
      }
    }

    const onWindowError = (e) => {
      if (isChunkLoadError(e?.error || e?.message)) {
        triggerChunkNoticeOnce()
      }
    }

    window.addEventListener('wishradar:sw-update', onSwUpdate)
    window.addEventListener('vite:preloadError', onVitePreloadError)
    window.addEventListener('unhandledrejection', onUnhandledRejection)
    window.addEventListener('error', onWindowError)

    return () => {
      window.removeEventListener('wishradar:sw-update', onSwUpdate)
      window.removeEventListener('vite:preloadError', onVitePreloadError)
      window.removeEventListener('unhandledrejection', onUnhandledRejection)
      window.removeEventListener('error', onWindowError)
    }
  }, [])

  if (!updateReady) return null

  const handleRefresh = () => {
    const waiting = waitingWorkerRef.current
    if (waiting) {
      let reloaded = false
      navigator.serviceWorker?.addEventListener?.('controllerchange', () => {
        if (!reloaded) {
          reloaded = true
          window.location.reload()
        }
      })
      waiting.postMessage({ type: 'SKIP_WAITING' })
      // Fallback reload if controllerchange doesn't fire promptly
      window.setTimeout(() => {
        if (!reloaded) {
          reloaded = true
          window.location.reload()
        }
      }, 600)
      return
    }
    window.location.reload()
  }

  return (
    <div className="wr-sw-update" role="status" aria-live="polite">
      <span>Update available</span>
      <button type="button" className="wr-sw-update__btn" onClick={handleRefresh}>
        Refresh
      </button>
    </div>
  )
}
