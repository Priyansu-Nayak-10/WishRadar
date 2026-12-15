export const INSTALL_DISMISSED_KEY = 'wishradar_pwa_install_dismissed_v1'
export const CHUNK_NOTICE_SESSION_KEY = 'wishradar_chunk_notice_shown_v1'

export function isStandaloneApp(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false
  try {
    if (win.matchMedia?.('(display-mode: standalone)')?.matches) return true
    if (win.navigator?.standalone === true) return true
  } catch {
    return false
  }
  return false
}

export function isIosSafari(
  ua = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  win = typeof window !== 'undefined' ? window : null
) {
  const agent = String(ua || '')
  const isIosDevice =
    /iPhone|iPad|iPod/i.test(agent) ||
    (win?.navigator?.platform === 'MacIntel' && Number(win?.navigator?.maxTouchPoints) > 1)
  if (!isIosDevice) return false
  // Exclude Chrome/Firefox/Edge iOS wrappers (only Safari has Share -> Add to Home Screen reliably, or Safari-based)
  if (/CriOS|FxiOS|EdgiOS|OPiOS/i.test(agent)) return false
  return /Safari/i.test(agent)
}

export function isInstallDismissed(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return false
  try {
    return storage.getItem(INSTALL_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissInstallBanner(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return
  try {
    storage.setItem(INSTALL_DISMISSED_KEY, '1')
  } catch {
    // Ignore storage errors
  }
}

export function shouldShowInstallBanner({
  isStandalone = false,
  hasDeferredPrompt = false,
  isIos = false,
  isDismissed = false,
} = {}) {
  if (isStandalone || isDismissed) return null
  if (hasDeferredPrompt) return 'prompt'
  if (isIos) return 'ios'
  return null
}

export function isChunkLoadError(errOrMessage) {
  const msg =
    typeof errOrMessage === 'string'
      ? errOrMessage
      : String(errOrMessage?.message || errOrMessage?.reason?.message || errOrMessage || '')
  return /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
    msg
  )
}

export function shouldTriggerChunkNotice(storage = typeof sessionStorage !== 'undefined' ? sessionStorage : null) {
  if (!storage) return true
  try {
    if (storage.getItem(CHUNK_NOTICE_SESSION_KEY) === '1') {
      return false
    }
    storage.setItem(CHUNK_NOTICE_SESSION_KEY, '1')
    return true
  } catch {
    return true
  }
}
