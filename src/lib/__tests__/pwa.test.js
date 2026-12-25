import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import {
  dismissInstallBanner,
  isChunkLoadError,
  isInstallDismissed,
  isIosSafari,
  shouldShowInstallBanner,
  shouldTriggerChunkNotice,
} from '../pwaInstall.js'

const ORIGIN = 'https://wishradar.vercel.app'
const ROOT = path.resolve(process.cwd())

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  }
}

function loadRealServiceWorker({ origin = ORIGIN, fetchImpl } = {}) {
  const swSource = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8')
  const listeners = new Map()
  const store = new Map()

  function getOrCreateCache(name) {
    if (!store.has(name)) store.set(name, new Map())
    const entries = store.get(name)
    const toKey = (req) => new URL(typeof req === 'string' ? req : req.url, origin).href
    return {
      async match(req) {
        return entries.get(toKey(req))
      },
      async put(req, res) {
        entries.set(toKey(req), res)
      },
      async delete(req) {
        return entries.delete(toKey(req))
      },
      async keys() {
        return [...entries.keys()].map((url) => ({ url }))
      },
      async addAll(urls) {
        for (const u of urls) {
          const full = toKey(u)
          entries.set(full, { status: 200, type: 'basic', url: full, clone() { return this } })
        }
      },
    }
  }

  const cachesMock = {
    async open(name) {
      return getOrCreateCache(name)
    },
    async keys() {
      return [...store.keys()]
    },
    async delete(name) {
      return store.delete(name)
    },
  }

  const selfMock = {
    location: { origin },
    clients: { async claim() {} },
    skipWaiting() {},
    addEventListener(type, fn) {
      listeners.set(type, fn)
    },
  }

  const context = vm.createContext({
    self: selfMock,
    caches: cachesMock,
    fetch: fetchImpl || (async () => ({ status: 200, type: 'basic', clone() { return this } })),
    URL,
    Response: class MockResponse {
      constructor(body, init = {}) {
        this.body = body
        this.status = init.status ?? 200
        this.headers = init.headers || {}
      }
    },
  })
  vm.runInContext(swSource, context)

  return {
    store,
    async dispatchInstall() {
      let waitPromise
      listeners.get('install')?.({ waitUntil: (p) => { waitPromise = p } })
      await waitPromise
    },
    async dispatchFetch(url, { method = 'GET', mode = 'cors' } = {}) {
      let handledPromise = null
      const event = {
        request: { url, method, mode },
        respondWith(p) {
          handledPromise = p
        },
      }
      listeners.get('fetch')?.(event)
      if (!handledPromise) return { handled: false, response: null }
      const response = await handledPromise
      return { handled: true, response }
    },
  }
}

describe('PWA caching rules, auth bypass, and CSP compliance', () => {
  it('real sw.js bypasses /api/*, /data/*.json, Supabase, /account, auth callbacks, and non-GET requests', async () => {
    const sw = loadRealServiceWorker()
    const mustBypass = [
      `${ORIGIN}/api/itad-prices`,
      `${ORIGIN}/api/itad-history?id=123`,
      `${ORIGIN}/data/epic-free-games.json`,
      `${ORIGIN}/data/itad-deals.json`,
      'https://vaxxjwllizbdxueppnqa.supabase.co/rest/v1/saved_games',
      'https://vaxxjwllizbdxueppnqa.supabase.co/auth/v1/token',
      `${ORIGIN}/account`,
      `${ORIGIN}/account/settings`,
      `${ORIGIN}/?code=oauth-auth-code`,
      `${ORIGIN}/#access_token=abc&token_type=bearer`,
      `${ORIGIN}/?error=access_denied`,
      `${ORIGIN}/sw.js`,
      `${ORIGIN}/sw-kill.js`,
      `${ORIGIN}/manifest.webmanifest`,
      'https://cdn.akamai.steamstatic.com/steam/apps/123/header.jpg',
    ]

    for (const url of mustBypass) {
      const res = await sw.dispatchFetch(url, { method: 'GET' })
      assert.equal(res.handled, false, `Expected sw.js to bypass ${url}`)
    }

    const postRes = await sw.dispatchFetch(`${ORIGIN}/deals`, { method: 'POST', mode: 'navigate' })
    assert.equal(postRes.handled, false)

    const navRes = await sw.dispatchFetch(`${ORIGIN}/deals`, { method: 'GET', mode: 'navigate' })
    assert.equal(navRes.handled, true)
  })

  it('real sw.js caches only 200 basic shell assets, trims to 60 entries, and serves offline.html when offline', async () => {
    let offlineMode = false
    let nextResponse = { status: 200, type: 'basic', clone() { return this } }
    const sw = loadRealServiceWorker({
      fetchImpl: async () => {
        if (offlineMode) throw new Error('Network offline')
        return nextResponse
      },
    })
    await sw.dispatchInstall()

    // Offline navigation falls back to cached /offline.html
    offlineMode = true
    const offlineNav = await sw.dispatchFetch(`${ORIGIN}/deals`, { mode: 'navigate' })
    assert.equal(offlineNav.handled, true)
    assert.equal(offlineNav.response.url, `${ORIGIN}/offline.html`)
    offlineMode = false

    // Non-basic or non-200 responses must NOT be cached
    for (const bad of [
      { status: 200, type: 'opaque', clone() { return this } },
      { status: 200, type: 'cors', clone() { return this } },
      { status: 206, type: 'basic', clone() { return this } },
      { status: 404, type: 'basic', clone() { return this } },
      { status: 500, type: 'basic', clone() { return this } },
    ]) {
      nextResponse = bad
      const url = `${ORIGIN}/assets/bad-${bad.status}-${bad.type}.js`
      await sw.dispatchFetch(url)
      assert.equal(sw.store.get('wishradar-shell-v1').has(url), false)
    }

    // 200 basic shell assets ARE cached and capped at 60 entries
    nextResponse = { status: 200, type: 'basic', clone() { return this } }
    for (let i = 0; i < 65; i++) {
      await sw.dispatchFetch(`${ORIGIN}/assets/chunk-${i}.js`)
    }
    assert.equal(sw.store.get('wishradar-shell-v1').size, 60)

    // Non-shell same-origin paths like /index.html or /data/itad-deals.json are not cached as shell assets
    assert.equal((await sw.dispatchFetch(`${ORIGIN}/index.html`)).handled, false)
    assert.equal((await sw.dispatchFetch(`${ORIGIN}/data/itad-deals.json`)).handled, false)
  })

  it('verifies sw.js, offline.html, index.html, and vercel.json satisfy CSP and cache limits', () => {
    const offlineHtml = fs.readFileSync(path.join(ROOT, 'public/offline.html'), 'utf8')
    assert.equal(/<script/i.test(offlineHtml), false, 'offline.html must have no inline/script tags')
    assert.equal(/\son[a-z]+=/i.test(offlineHtml), false, 'offline.html must have no inline event handlers')
    assert.equal(/\sstyle=/i.test(offlineHtml), false, 'offline.html must have no inline style attributes')
    assert.match(offlineHtml, /href="\/offline\.css"/)

    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
    assert.match(indexHtml, /<script src="\/sw-kill\.js"><\/script>/)

    const swJs = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8')
    assert.match(swJs, /MAX_CACHE_ENTRIES = 60/)
    assert.match(swJs, /response\.status === 200 && response\.type === 'basic'/)
    assert.match(swJs, /\/account/)
    assert.match(swJs, /\/api\//)
    assert.match(swJs, /\/data\//)

    const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'))
    const cspHeader = vercel.headers[0].headers.find((h) => h.key === 'Content-Security-Policy')
    assert.match(cspHeader.value, /worker-src 'self'/)
    assert.match(cspHeader.value, /manifest-src 'self'/)

    const swRule = vercel.headers.find((h) => h.source === '/sw.js')
    assert.ok(swRule)
    assert.equal(
      swRule.headers.find((h) => h.key === 'Cache-Control').value,
      'no-cache, no-store, must-revalidate'
    )
  })

  it('install banner respects standalone mode, iOS Safari detection, and persistent dismissal', () => {
    const storage = createMemoryStorage()
    assert.equal(isInstallDismissed(storage), false)
    assert.equal(
      shouldShowInstallBanner({ isStandalone: true, hasDeferredPrompt: true, isIos: false, isDismissed: false }),
      null
    )
    assert.equal(
      shouldShowInstallBanner({ isStandalone: false, hasDeferredPrompt: true, isIos: false, isDismissed: false }),
      'prompt'
    )
    assert.equal(
      shouldShowInstallBanner({ isStandalone: false, hasDeferredPrompt: false, isIos: true, isDismissed: false }),
      'ios'
    )

    dismissInstallBanner(storage)
    assert.equal(isInstallDismissed(storage), true)
    assert.equal(
      shouldShowInstallBanner({
        isStandalone: false,
        hasDeferredPrompt: true,
        isIos: true,
        isDismissed: isInstallDismissed(storage),
      }),
      null
    )

    assert.equal(
      isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'),
      true
    )
    assert.equal(
      isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) CriOS/120.0 Mobile/15E148 Safari/604.1'),
      false
    )
  })

  it('chunk load error detector and session loop guard trigger at most once per session', () => {
    assert.equal(isChunkLoadError(new Error('Failed to fetch dynamically imported module: /assets/Deals-123.js')), true)
    assert.equal(isChunkLoadError('ChunkLoadError: Loading chunk 42 failed.'), true)
    assert.equal(isChunkLoadError('NetworkError when attempting to fetch resource'), false)

    const session = createMemoryStorage()
    assert.equal(shouldTriggerChunkNotice(session), true)
    assert.equal(shouldTriggerChunkNotice(session), false)
    assert.equal(shouldTriggerChunkNotice(session), false)
  })
})
