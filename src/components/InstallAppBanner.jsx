import { useEffect, useState } from 'react'
import { CloseIcon } from './icons'
import {
  dismissInstallBanner,
  isInstallDismissed,
  isIosSafari,
  isStandaloneApp,
  shouldShowInstallBanner,
} from '../lib/pwaInstall'

export default function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [dismissed, setDismissed] = useState(() => isInstallDismissed())
  const [standalone, setStandalone] = useState(() => isStandaloneApp())
  const [isIos] = useState(() => isIosSafari())

  useEffect(() => {
    if (typeof window === 'undefined') return

    const onBeforeInstallPrompt = (e) => {
      e.preventDefault()
      setDeferredPrompt(e)
    }

    const onAppInstalled = () => {
      setStandalone(true)
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }, [])

  const mode = shouldShowInstallBanner({
    isStandalone: standalone,
    hasDeferredPrompt: Boolean(deferredPrompt),
    isIos,
    isDismissed: dismissed,
  })

  if (!mode) return null

  const handleInstall = async () => {
    if (!deferredPrompt) return
    try {
      await deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      if (choice?.outcome === 'accepted') {
        setStandalone(true)
      }
    } catch {
      // Ignore prompt errors
    } finally {
      setDeferredPrompt(null)
    }
  }

  const handleDismiss = () => {
    dismissInstallBanner()
    setDismissed(true)
  }

  return (
    <aside className="wr-pwa-banner" aria-label="Install WishRadar app">
      {mode === 'prompt' ? (
        <>
          <span className="wr-pwa-banner__text">Install WishRadar for quick access</span>
          <button type="button" className="wr-pwa-banner__btn" onClick={handleInstall}>
            Install app
          </button>
        </>
      ) : (
        <span className="wr-pwa-banner__text">
          Install WishRadar: tap Share, then <strong>Add to Home Screen</strong>
        </span>
      )}
      <button
        type="button"
        className="wr-pwa-banner__close"
        onClick={handleDismiss}
        aria-label="Dismiss install prompt"
      >
        <CloseIcon size={14} />
      </button>
    </aside>
  )
}
