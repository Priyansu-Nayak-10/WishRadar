const CACHE_NAME = 'wishradar-shell-v1'
const MAX_CACHE_ENTRIES = 60

const OFFLINE_SHELL_URLS = [
  '/offline.html',
  '/offline.css',
  '/icon-192.png',
]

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

function hasAuthParams(url) {
  const sp = url.searchParams
  if (
    sp.has('code') ||
    sp.has('error') ||
    sp.has('error_description') ||
    sp.has('token_hash') ||
    sp.has('type')
  ) {
    return true
  }
  return /access_token=|refresh_token=|error=|error_description=/i.test(url.hash || '')
}

function shouldBypass(request, url) {
  if (request.method !== 'GET') return true
  if (url.origin !== self.location.origin) return true
  const path = url.pathname
  if (path.startsWith('/api/') || path.startsWith('/data/') || BYPASS_EXACT.has(path)) {
    return true
  }
  if (path === '/account' || path.startsWith('/account/')) {
    return true
  }
  if (hasAuthParams(url)) {
    return true
  }
  return false
}

function isShellAsset(url) {
  if (url.pathname.startsWith('/assets/')) return true
  return STATIC_SHELL_EXACT.has(url.pathname)
}

async function trimCache(cache) {
  const keys = await cache.keys()
  const excess = keys.length - MAX_CACHE_ENTRIES
  if (excess <= 0) return
  for (let i = 0; i < excess; i++) {
    await cache.delete(keys[i])
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(OFFLINE_SHELL_URLS))
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('wishradar-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('fetch', (event) => {
  let url
  try {
    url = new URL(event.request.url)
  } catch {
    return
  }

  if (shouldBypass(event.request, url)) {
    return
  }

  // Navigation requests (index.html): network-first, offline fallback only when offline
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(async () => {
        const cache = await caches.open(CACHE_NAME)
        const offline = await cache.match('/offline.html')
        return offline || new Response("You're offline.", {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        })
      })
    )
    return
  }

  if (!isShellAsset(url)) {
    return
  }

  // Hashed assets & shell files: cache-first, capped at 60 entries, 200 basic only
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(event.request)
      if (cached) return cached

      const response = await fetch(event.request)
      if (response && response.status === 200 && response.type === 'basic') {
        await cache.put(event.request, response.clone())
        await trimCache(cache)
      }
      return response
    })
  )
})
