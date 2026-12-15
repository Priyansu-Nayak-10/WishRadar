import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  isCacheableResponse,
  isCacheableShellAsset,
  MAX_ASSET_CACHE_ENTRIES,
  shouldBypassServiceWorker,
} from '../pwaCacheRules.js'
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

describe('PWA caching rules, auth bypass, and CSP compliance', () => {
  it('bypasses /api/*, /data/*.json, Supabase, /account, auth callbacks, and non-GET requests', () => {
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
      assert.equal(
        shouldBypassServiceWorker(url, { method: 'GET', origin: ORIGIN }),
        true,
        `Expected bypass for ${url}`
      )
    }

    assert.equal(
      shouldBypassServiceWorker(`${ORIGIN}/deals`, { method: 'POST', origin: ORIGIN }),
      true
    )
    assert.equal(
      shouldBypassServiceWorker(`${ORIGIN}/deals`, { method: 'GET', origin: ORIGIN }),
      false
    )
  })

  it('caches only hashed shell assets and offline assets with 200 basic responses', () => {
    assert.equal(MAX_ASSET_CACHE_ENTRIES, 60)
    assert.equal(isCacheableShellAsset(`${ORIGIN}/assets/index-abc123.js`, { origin: ORIGIN }), true)
    assert.equal(isCacheableShellAsset(`${ORIGIN}/assets/index-abc123.css`, { origin: ORIGIN }), true)
    assert.equal(isCacheableShellAsset(`${ORIGIN}/offline.html`, { origin: ORIGIN }), true)
    assert.equal(isCacheableShellAsset(`${ORIGIN}/offline.css`, { origin: ORIGIN }), true)
    assert.equal(isCacheableShellAsset(`${ORIGIN}/icon-192.png`, { origin: ORIGIN }), true)

    assert.equal(isCacheableShellAsset(`${ORIGIN}/data/itad-deals.json`, { origin: ORIGIN }), false)
    assert.equal(isCacheableShellAsset(`${ORIGIN}/index.html`, { origin: ORIGIN }), false)
    assert.equal(isCacheableShellAsset('https://fonts.googleapis.com/css2', { origin: ORIGIN }), false)

    assert.equal(isCacheableResponse({ status: 200, type: 'basic' }), true)
    assert.equal(isCacheableResponse({ status: 200, type: 'opaque' }), false)
    assert.equal(isCacheableResponse({ status: 200, type: 'cors' }), false)
    assert.equal(isCacheableResponse({ status: 206, type: 'basic' }), false)
    assert.equal(isCacheableResponse({ status: 404, type: 'basic' }), false)
    assert.equal(isCacheableResponse({ status: 500, type: 'basic' }), false)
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
