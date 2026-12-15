export const PWA_CACHE_VERSION = 'v1'
export const PWA_CACHE_NAME = `wishradar-shell-${PWA_CACHE_VERSION}`
export const MAX_ASSET_CACHE_ENTRIES = 60

const STATIC_SHELL_EXACT = new Set([
  '/offline.html',
  '/offline.css',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon-180.png',
  '/favicon.svg',
  '/favicon.ico',
])

const BYPASS_EXACT = new Set([
  '/sw.js',
  '/sw-kill.js',
  '/manifest.webmanifest',
])

export function hasAuthCallbackParams(url) {
  if (!url) return false
  const sp = url.searchParams
  if (
    sp &&
    (sp.has('code') ||
      sp.has('error') ||
      sp.has('error_description') ||
      sp.has('token_hash') ||
      sp.has('type'))
  ) {
    return true
  }
  const hash = String(url.hash || '')
  return /access_token=|refresh_token=|error=|error_description=/i.test(hash)
}

export function shouldBypassServiceWorker(urlInput, { method = 'GET', origin } = {}) {
  if (String(method).toUpperCase() !== 'GET') return true

  let url
  try {
    url = urlInput instanceof URL ? urlInput : new URL(String(urlInput), origin || 'https://wishradar.vercel.app')
  } catch {
    return true
  }

  if (origin && url.origin !== origin) return true
  const path = url.pathname

  if (
    path.startsWith('/api/') ||
    path.startsWith('/data/') ||
    BYPASS_EXACT.has(path)
  ) {
    return true
  }

  if (path === '/account' || path.startsWith('/account/')) {
    return true
  }

  if (hasAuthCallbackParams(url)) {
    return true
  }

  return false
}

export function isCacheableShellAsset(urlInput, { origin } = {}) {
  let url
  try {
    url = urlInput instanceof URL ? urlInput : new URL(String(urlInput), origin || 'https://wishradar.vercel.app')
  } catch {
    return false
  }
  if (origin && url.origin !== origin) return false
  const path = url.pathname
  if (path.startsWith('/assets/')) return true
  return STATIC_SHELL_EXACT.has(path)
}

export function isCacheableResponse(response) {
  return Boolean(response && response.status === 200 && response.type === 'basic')
}
