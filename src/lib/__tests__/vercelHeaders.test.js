import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const vercelJsonPath = path.resolve(__dirname, '../../../vercel.json')

describe('vercel.json security and caching headers configuration', () => {
  it('parses as valid JSON', () => {
    const raw = fs.readFileSync(vercelJsonPath, 'utf8')
    assert.doesNotThrow(() => JSON.parse(raw))
  })

  it('contains security headers rule applying to source "/(.*)"', () => {
    const config = JSON.parse(fs.readFileSync(vercelJsonPath, 'utf8'))
    assert.ok(Array.isArray(config.headers))

    const globalRule = config.headers.find((rule) => rule.source === '/(.*)')
    assert.ok(globalRule, 'Missing header rule with source "/(.*)"')

    const headersMap = Object.fromEntries(globalRule.headers.map((h) => [h.key, h.value]))

    // 1. Simple security headers
    assert.equal(headersMap['X-Content-Type-Options'], 'nosniff')
    assert.equal(headersMap['Referrer-Policy'], 'strict-origin-when-cross-origin')
    assert.equal(headersMap['X-Frame-Options'], 'DENY')
    assert.ok(headersMap['Permissions-Policy'])
    assert.ok(headersMap['Permissions-Policy'].includes('camera=()'))

    // 2. Enforced CSP and HSTS
    assert.ok(headersMap['Content-Security-Policy'], 'Missing enforced Content-Security-Policy header')
    assert.equal(headersMap['Content-Security-Policy-Report-Only'], undefined)
    assert.ok(headersMap['Strict-Transport-Security']?.includes('max-age='))

    const csp = headersMap['Content-Security-Policy']
    assert.ok(csp.includes("object-src 'none'"), 'CSP must include object-src none')
    assert.ok(csp.includes("frame-ancestors 'none'"), 'CSP must include frame-ancestors none')
    assert.ok(!csp.includes("'unsafe-eval'"), 'CSP must not contain unsafe-eval')
    assert.ok(csp.includes("img-src 'self' data: blob: https:"), 'CSP must allow broad https for game and news images')
  })

  it('preserves existing Cache-Control rules and rewrite', () => {
    const config = JSON.parse(fs.readFileSync(vercelJsonPath, 'utf8'))

    // Assets cache rule
    const assetsRule = config.headers.find((r) => r.source === '/assets/(.*)')
    assert.ok(assetsRule)
    const assetHeader = assetsRule.headers.find((h) => h.key === 'Cache-Control')
    assert.equal(assetHeader?.value, 'public, max-age=31536000, immutable')

    // Data snapshots cache rule
    const dataRule = config.headers.find((r) => r.source === '/data/(.*)')
    assert.ok(dataRule)
    const dataHeader = dataRule.headers.find((h) => h.key === 'Cache-Control')
    assert.equal(dataHeader?.value, 'public, max-age=300, stale-while-revalidate=600')

    // Index.html cache rule
    const indexRule = config.headers.find((r) => r.source === '/index.html')
    assert.ok(indexRule)
    const indexHeader = indexRule.headers.find((h) => h.key === 'Cache-Control')
    assert.equal(indexHeader?.value, 'public, max-age=0, must-revalidate')

    // SPA rewrite
    assert.ok(Array.isArray(config.rewrites))
    const spaRewrite = config.rewrites.find((r) => r.destination === '/index.html')
    assert.equal(spaRewrite?.source, '/((?!data/|api/|assets/|manifest\\.webmanifest).*)')
  })
})
