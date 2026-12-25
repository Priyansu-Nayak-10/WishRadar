import { describe, it, mock } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { runTelegramAlerts, supabaseSelectAll } from '../../../scripts/sendTelegramAlerts.mjs'
import { freeGameMergeKey } from '../freeGames.js'

function createFakeEnvAndFetch(db, { failOn = {} } = {}) {
  const telegramSent = []
  const postCalls = []
  db.job_health = db.job_health || []
  db.dismissed_free_alerts = db.dismissed_free_alerts || []
  db.telegram_alert_actions = db.telegram_alert_actions || []
  db.error_log = db.error_log || []

  const fakeFetch = async (url, options = {}) => {
    const urlStr = String(url)
    const method = (options.method || 'GET').toUpperCase()
    const body = options.body ? JSON.parse(options.body) : null

    if (urlStr.startsWith('https://api.telegram.org/')) {
      telegramSent.push({
        method: urlStr.split('/').pop(),
        chat_id: body.chat_id,
        caption: body.caption || body.text || '',
      })
      return new Response(JSON.stringify({ ok: true, result: { message_id: telegramSent.length } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    if (urlStr.startsWith('https://fake.supabase.co/rest/v1/')) {
      const path = urlStr.replace('https://fake.supabase.co/rest/v1/', '')
      const [table, query = ''] = path.split('?')

      if (failOn[`${method}:${table}`]) {
        return new Response(JSON.stringify({ message: `Injected ${method} ${table} failure` }), {
          status: 500,
        })
      }

      if (method === 'GET') {
        if (table === 'free_game_windows') {
          return new Response(JSON.stringify(db.free_game_windows), { status: 200 })
        }
        if (table === 'notification_settings') {
          return new Response(JSON.stringify(db.notification_settings), { status: 200 })
        }
        if (table === 'telegram_connections') {
          return new Response(
            JSON.stringify(db.telegram_connections.filter((c) => c.active)),
            { status: 200 }
          )
        }
        if (table === 'saved_games') {
          const isLibrary = query.includes('list_type=eq.library')
          const isWishlist = query.includes('list_type=eq.wishlist')
          const rows = db.saved_games.filter((g) =>
            isLibrary ? g.list_type === 'library' : isWishlist ? g.list_type === 'wishlist' : true
          )
          return new Response(JSON.stringify(rows), { status: 200 })
        }
        if (table === 'sent_alerts') {
          return new Response(JSON.stringify(db.sent_alerts), { status: 200 })
        }
        if (table === 'dismissed_free_alerts') {
          return new Response(JSON.stringify(db.dismissed_free_alerts), { status: 200 })
        }
        if (table === 'game_price_ids') {
          return new Response(JSON.stringify([]), { status: 200 })
        }
      }

      if (method === 'DELETE') {
        if (table === 'telegram_alert_actions') {
          const match = query.match(/expires_at=lt\.([^&]+)/)
          if (match) {
            const cutoffMs = Date.parse(decodeURIComponent(match[1]))
            db.telegram_alert_actions = db.telegram_alert_actions.filter(
              (t) => Date.parse(t.expires_at) >= cutoffMs
            )
          }
          return new Response(null, { status: 204 })
        }
      }

      if (method === 'POST') {
        postCalls.push({ table, body })
        if (table === 'free_game_windows') {
          for (const row of body) {
            const idx = db.free_game_windows.findIndex((r) => r.game_key === row.game_key)
            if (idx >= 0) {
              db.free_game_windows[idx] = { ...db.free_game_windows[idx], ...row }
            } else {
              db.free_game_windows.push({ ...row })
            }
          }
          return new Response(null, { status: 204 })
        }
        if (table === 'sent_alerts') {
          for (const row of body) {
            const exists = db.sent_alerts.some(
              (a) =>
                a.user_id === row.user_id &&
                a.game_key === row.game_key &&
                a.window_start === row.window_start &&
                a.alert_kind === row.alert_kind
            )
            if (!exists) {
              db.sent_alerts.push({ ...row, sent_at: new Date().toISOString() })
            }
          }
          return new Response(null, { status: 204 })
        }
        if (table === 'job_health') {
          for (const row of body) {
            const idx = db.job_health.findIndex((r) => r.job_name === row.job_name)
            if (idx >= 0) {
              db.job_health[idx] = { ...db.job_health[idx], ...row }
            } else {
              db.job_health.push({ ...row })
            }
          }
          return new Response(null, { status: 204 })
        }
        if (table === 'telegram_alert_actions') {
          for (const row of body) {
            db.telegram_alert_actions.push({ ...row })
          }
          return new Response(null, { status: 204 })
        }
        if (table === 'error_log') {
          for (const row of body) {
            db.error_log.push({ ...row })
          }
          return new Response(null, { status: 204 })
        }
      }

      return new Response(JSON.stringify({}), { status: 200 })
    }

    throw new Error(`Unexpected fetch URL in test: ${urlStr}`)
  }

  return { fakeFetch, telegramSent, postCalls }
}

async function runSenderOnce({ initialDb, nowMs, failOn = {} }) {
  const db = structuredClone(initialDb)
  const { fakeFetch, telegramSent, postCalls } = createFakeEnvAndFetch(db, { failOn })

  const prevEnv = {
    DRY_RUN: process.env.DRY_RUN,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    ITAD_API_KEY: process.env.ITAD_API_KEY,
  }
  const prevFetch = globalThis.fetch

  process.env.DRY_RUN = ''
  process.env.SUPABASE_URL = 'https://fake.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-key'
  process.env.TELEGRAM_BOT_TOKEN = 'fake-bot-token'
  process.env.ITAD_API_KEY = ''
  globalThis.fetch = fakeFetch

  if (nowMs) {
    mock.timers.enable({ apis: ['Date'], now: nowMs })
  }

  try {
    await runTelegramAlerts()
    return { db, telegramSent, postCalls }
  } finally {
    if (nowMs) {
      mock.timers.reset()
    }
    globalThis.fetch = prevFetch
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
}

async function runSenderTwice({ initialDb, nowMs }) {
  const db = structuredClone(initialDb)
  const { fakeFetch, telegramSent } = createFakeEnvAndFetch(db)

  const prevEnv = {
    DRY_RUN: process.env.DRY_RUN,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    ITAD_API_KEY: process.env.ITAD_API_KEY,
  }
  const prevFetch = globalThis.fetch

  process.env.DRY_RUN = ''
  process.env.SUPABASE_URL = 'https://fake.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-key'
  process.env.TELEGRAM_BOT_TOKEN = 'fake-bot-token'
  process.env.ITAD_API_KEY = ''
  globalThis.fetch = fakeFetch

  if (nowMs) {
    mock.timers.enable({ apis: ['Date'], now: nowMs })
  }

  try {
    await runTelegramAlerts()
    const sentRun1 = telegramSent.splice(0, telegramSent.length)

    await runTelegramAlerts()
    const sentRun2 = telegramSent.splice(0, telegramSent.length)

    return { db, sentRun1, sentRun2 }
  } finally {
    if (nowMs) {
      mock.timers.reset()
    }
    globalThis.fetch = prevFetch
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
}

describe('sendTelegramAlerts two-run persistence proof', () => {
  const baseUsers = {
    notification_settings: [
      { user_id: 'user-1', enabled: true, free_games_scope: 'all', free_platforms: ['pc'], ending_hours: 6 },
    ],
    telegram_connections: [{ user_id: 'user-1', chat_id: 'chat-1', active: true }],
    saved_games: [],
    sent_alerts: [],
  }

  it('empty free_game_windows table: should NOT blast already-live GamerPower games on Run 1 or Run 2', async () => {
    const { db, sentRun1, sentRun2 } = await runSenderTwice({
      initialDb: { ...baseUsers, free_game_windows: [] },
      nowMs: Date.parse('2026-12-14T06:00:00.000Z'),
    })

    const ruleboundRun1 = sentRun1.filter((m) => m.caption.includes('Rulebound'))
    const ruleboundRun2 = sentRun2.filter((m) => m.caption.includes('Rulebound'))
    assert.equal(ruleboundRun1.length, 0, `Expected 0 Rulebound alerts on Run 1, got: ${JSON.stringify(ruleboundRun1)}`)
    assert.equal(ruleboundRun2.length, 0, `Expected 0 Rulebound alerts on Run 2, got: ${JSON.stringify(ruleboundRun2)}`)
    const saved = db.free_game_windows.find((w) => w.game_key === 'title:rulebound')
    assert.ok(saved)
    assert.equal(saved.skip_first_alert, true)
  })

  it('seeded free_game_windows (old code with start_at=null): should NOT send FREE NOW on Run 1 or Run 2 and persists skip_first_alert', async () => {
    const { db, sentRun1, sentRun2 } = await runSenderTwice({
      initialDb: {
        ...baseUsers,
        free_game_windows: [
          {
            game_key: 'title:rulebound',
            title: 'Rulebound',
            normalized_title: 'rulebound',
            platform: 'PC, itch.io',
            source: 'GamerPower',
            start_at: null,
            end_at: '2026-12-31T23:59:00.000Z',
            updated_at: '2026-12-14T00:00:00.000Z',
          },
        ],
      },
      nowMs: Date.parse('2026-12-14T06:00:00.000Z'),
    })

    const ruleboundRun1 = sentRun1.filter((m) => m.caption.includes('Rulebound'))
    const ruleboundRun2 = sentRun2.filter((m) => m.caption.includes('Rulebound'))
    assert.equal(ruleboundRun1.length, 0, `Expected 0 Rulebound alerts on Run 1, got: ${JSON.stringify(ruleboundRun1)}`)
    assert.equal(ruleboundRun2.length, 0, `Expected 0 Rulebound alerts on Run 2, got: ${JSON.stringify(ruleboundRun2)}`)
    const saved = db.free_game_windows.find((w) => w.game_key === 'title:rulebound')
    assert.equal(saved.skip_first_alert, true)
  })

  it('ending_soon still fires once for suppressed-first-alert game and is not resent on Run 2', async () => {
    const { sentRun1, sentRun2 } = await runSenderTwice({
      initialDb: {
        ...baseUsers,
        free_game_windows: [
          {
            game_key: 'title:rulebound',
            title: 'Rulebound',
            normalized_title: 'rulebound',
            platform: 'PC, itch.io',
            source: 'GamerPower',
            start_at: '2026-12-14T00:00:00.000Z',
            end_at: '2026-12-31T23:59:00.000Z',
            skip_first_alert: true,
            updated_at: '2026-12-14T00:00:00.000Z',
          },
        ],
      },
      nowMs: Date.parse('2026-12-31T20:00:00.000Z'),
    })

    const ruleboundRun1 = sentRun1.filter((m) => m.caption.includes('Rulebound'))
    const ruleboundRun2 = sentRun2.filter((m) => m.caption.includes('Rulebound'))
    assert.equal(ruleboundRun1.length, 1)
    assert.match(ruleboundRun1[0].caption, /^ENDING IN 4 HOURS\n/)
    assert.equal(ruleboundRun2.length, 0)
  })

  it('genuinely new GamerPower giveaway (table non-empty, no row for game yet): sends FREE NOW once on Run 1 and not on Run 2', async () => {
    const { db, sentRun1, sentRun2 } = await runSenderTwice({
      initialDb: {
        ...baseUsers,
        free_game_windows: [
          {
            game_key: 'title:othergame',
            title: 'Other Game',
            normalized_title: 'othergame',
            platform: 'PC',
            source: 'GamerPower',
            start_at: '2026-12-01T00:00:00.000Z',
            end_at: '2026-12-20T00:00:00.000Z',
            skip_first_alert: false,
            updated_at: '2026-12-01T00:00:00.000Z',
          },
        ],
      },
      nowMs: Date.parse('2026-12-14T06:00:00.000Z'),
    })

    const ruleboundRun1 = sentRun1.filter((m) => m.caption.includes('Rulebound'))
    const ruleboundRun2 = sentRun2.filter((m) => m.caption.includes('Rulebound'))
    assert.equal(ruleboundRun1.length, 1)
    assert.match(ruleboundRun1[0].caption, /^FREE NOW\n/)
    assert.equal(ruleboundRun2.length, 0)
    const saved = db.free_game_windows.find((w) => w.game_key === 'title:rulebound')
    assert.equal(saved.skip_first_alert, false)
  })

  it('seeded sent_alerts with old window_start=end_at: should NOT resend ending_soon', async () => {
    const { sentRun1, sentRun2 } = await runSenderTwice({
      initialDb: {
        ...baseUsers,
        free_game_windows: [
          {
            game_key: 'title:rulebound',
            title: 'Rulebound',
            normalized_title: 'rulebound',
            platform: 'PC, itch.io',
            source: 'GamerPower',
            start_at: null,
            end_at: '2026-12-31T23:59:00.000Z',
            updated_at: '2026-12-14T00:00:00.000Z',
          },
        ],
        sent_alerts: [
          {
            user_id: 'user-1',
            game_key: 'title:rulebound',
            window_start: '2026-12-31T23:59:00.000Z',
            alert_kind: 'ending_soon',
          },
        ],
      },
      nowMs: Date.parse('2026-12-31T20:00:00.000Z'),
    })

    const ruleboundRun1 = sentRun1.filter((m) => m.caption.includes('Rulebound'))
    const ruleboundRun2 = sentRun2.filter((m) => m.caption.includes('Rulebound'))
    assert.equal(ruleboundRun1.length, 0, `Expected 0 Rulebound alerts on Run 1, got: ${JSON.stringify(ruleboundRun1)}`)
    assert.equal(ruleboundRun2.length, 0, `Expected 0 Rulebound alerts on Run 2, got: ${JSON.stringify(ruleboundRun2)}`)
  })

  it('aborts before any upsert or Telegram send when free_game_windows read fails', async () => {
    const db = {
      ...baseUsers,
      free_game_windows: [],
    }
    const { fakeFetch, telegramSent, postCalls } = createFakeEnvAndFetch(db, {
      failOn: { 'GET:free_game_windows': true },
    })

    const prevEnv = {
      DRY_RUN: process.env.DRY_RUN,
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    }
    const prevFetch = globalThis.fetch
    process.env.DRY_RUN = ''
    process.env.SUPABASE_URL = 'https://fake.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-key'
    process.env.TELEGRAM_BOT_TOKEN = 'fake-bot-token'
    globalThis.fetch = fakeFetch

    try {
      await assert.rejects(() => runTelegramAlerts(), /Supabase GET free_game_windows/)
      assert.equal(postCalls.length, 0)
      assert.equal(telegramSent.length, 0)
    } finally {
      globalThis.fetch = prevFetch
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
    }
  })

  it('aborts before any Telegram send or sent_alerts insert when sent_alerts read fails', async () => {
    const db = {
      ...baseUsers,
      free_game_windows: [],
    }
    const { fakeFetch, telegramSent, postCalls } = createFakeEnvAndFetch(db, {
      failOn: { 'GET:sent_alerts': true },
    })

    const prevEnv = {
      DRY_RUN: process.env.DRY_RUN,
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    }
    const prevFetch = globalThis.fetch
    process.env.DRY_RUN = ''
    process.env.SUPABASE_URL = 'https://fake.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-key'
    process.env.TELEGRAM_BOT_TOKEN = 'fake-bot-token'
    globalThis.fetch = fakeFetch

    try {
      await assert.rejects(() => runTelegramAlerts(), /Supabase GET sent_alerts/)
      assert.equal(telegramSent.length, 0)
      assert.equal(postCalls.filter((p) => p.table === 'sent_alerts').length, 0)
    } finally {
      globalThis.fetch = prevFetch
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
    }
  })

  it('updates only last_success_at and updated_at on job_health (leaving failing_since and last_warned_at untouched)', async () => {
    const { db, postCalls } = await runSenderOnce({
      initialDb: {
        ...baseUsers,
        free_game_windows: [],
        job_health: [
          {
            job_name: 'telegram-alerts',
            last_success_at: '2026-12-14T00:00:00.000Z',
            failing_since: '2026-12-14T03:00:00.000Z',
            last_warned_at: '2026-12-14T03:00:00.000Z',
            updated_at: '2026-12-14T03:00:00.000Z',
          },
        ],
      },
      nowMs: Date.parse('2026-12-14T06:00:00.000Z'),
    })

    const healthPost = postCalls.find((p) => p.table === 'job_health')
    assert.ok(healthPost)
    assert.deepEqual(Object.keys(healthPost.body[0]).sort(), [
      'job_name',
      'last_success_at',
      'updated_at',
    ])
    assert.equal(db.job_health[0].failing_since, '2026-12-14T03:00:00.000Z')
    assert.equal(db.job_health[0].last_warned_at, '2026-12-14T03:00:00.000Z')
    assert.equal(db.job_health[0].last_success_at, '2026-12-14T06:00:00.000Z')
  })

  it('logs and does not throw or roll back sent_alerts when job_health write fails', async () => {
    const { db, telegramSent } = await runSenderOnce({
      initialDb: {
        ...baseUsers,
        free_game_windows: [
          {
            game_key: 'title:othergame',
            title: 'Other Game',
            normalized_title: 'othergame',
            platform: 'PC',
            source: 'GamerPower',
            start_at: '2026-12-01T00:00:00.000Z',
            end_at: '2026-12-20T00:00:00.000Z',
            skip_first_alert: false,
            updated_at: '2026-12-01T00:00:00.000Z',
          },
        ],
      },
      nowMs: Date.parse('2026-12-14T06:00:00.000Z'),
      failOn: { 'POST:job_health': true },
    })

    assert.ok(telegramSent.length > 0)
    assert.equal(db.sent_alerts.length, telegramSent.length)
  })

  it('skips ending_soon reminder after a dismissed_free_alerts press and cleans expired action tokens', async () => {
    const { db, telegramSent } = await runSenderOnce({
      initialDb: {
        ...baseUsers,
        free_game_windows: [
          {
            game_key: 'title:rulebound',
            title: 'Rulebound',
            normalized_title: 'rulebound',
            platform: 'PC, itch.io',
            source: 'GamerPower',
            start_at: '2026-12-14T00:00:00.000Z',
            end_at: '2026-12-31T23:59:00.000Z',
            skip_first_alert: true,
            updated_at: '2026-12-14T00:00:00.000Z',
          },
        ],
        dismissed_free_alerts: [
          {
            user_id: 'user-1',
            game_key: 'title:rulebound',
            window_start: '2026-12-14T00:00:00.000Z',
            action: 'dismiss',
          },
        ],
        telegram_alert_actions: [
          {
            token: 'expiredtoken1234567890',
            user_id: 'user-1',
            game_key: 'title:old',
            window_start: '2026-12-01T00:00:00.000Z',
            action: 'claim',
            title: 'Old Game',
            expires_at: '2026-12-10T00:00:00.000Z',
          },
          {
            token: 'freshtoken123456789012',
            user_id: 'user-1',
            game_key: 'title:rulebound',
            window_start: '2026-12-14T00:00:00.000Z',
            action: 'claim',
            title: 'Rulebound',
            expires_at: '2027-01-01T23:59:00.000Z',
          },
        ],
      },
      nowMs: Date.parse('2026-12-31T20:00:00.000Z'),
    })

    const ruleboundAlerts = telegramSent.filter((m) => m.caption.includes('Rulebound'))
    assert.equal(ruleboundAlerts.length, 0)
    assert.equal(db.telegram_alert_actions.some((t) => t.token === 'expiredtoken1234567890'), false)
    assert.equal(db.telegram_alert_actions.some((t) => t.token === 'freshtoken123456789012'), true)
  })

  it('uses default settings for active connections missing a notification_settings row and still respects skip_first_alert', async () => {
    const { telegramSent } = await runSenderOnce({
      initialDb: {
        notification_settings: [],
        saved_games: [],
        sent_alerts: [],
        telegram_connections: [
          {
            user_id: 'user-default',
            chat_id: '999001',
            active: true,
            telegram_bot: 'main',
          },
        ],
        free_game_windows: [
          {
            game_key: 'title:rulebound',
            title: 'Rulebound',
            normalized_title: 'rulebound',
            platform: 'PC, itch.io',
            source: 'GamerPower',
            start_at: '2026-12-14T00:00:00.000Z',
            end_at: '2026-12-31T23:59:00.000Z',
            skip_first_alert: true,
            updated_at: '2026-12-14T00:00:00.000Z',
          },
          {
            game_key: 'title:freshdrop',
            title: 'Fresh Drop',
            normalized_title: 'freshdrop',
            platform: 'PC',
            source: 'GamerPower',
            start_at: '2026-12-14T00:00:00.000Z',
            end_at: '2026-12-20T00:00:00.000Z',
            skip_first_alert: false,
            updated_at: '2026-12-14T00:00:00.000Z',
          },
        ],
      },
      nowMs: Date.parse('2026-12-14T06:00:00.000Z'),
    })

    const ruleboundAlerts = telegramSent.filter((m) => m.caption.includes('Rulebound'))
    assert.equal(ruleboundAlerts.length, 0)
    assert.ok(telegramSent.length > 0)
  })

  it('paginates stably across 3 pages using unique ordering column', async () => {
    const requestedPaths = []
    const dataset = Array.from({ length: 5 }, (_, i) => ({ id: `row-${i + 1}` }))

    const result = await supabaseSelectAll('sent_alerts?select=*', {
      orderBy: 'id',
      pageSize: 2,
      fetchPage: async (pagePath) => {
        requestedPaths.push(pagePath)
        const offsetMatch = pagePath.match(/offset=(\d+)/)
        const limitMatch = pagePath.match(/limit=(\d+)/)
        const offset = Number(offsetMatch[1])
        const limit = Number(limitMatch[1])
        return dataset.slice(offset, offset + limit)
      },
    })

    assert.equal(requestedPaths.length, 3)
    assert.deepEqual(requestedPaths, [
      'sent_alerts?select=*&order=id.asc&limit=2&offset=0',
      'sent_alerts?select=*&order=id.asc&limit=2&offset=2',
      'sent_alerts?select=*&order=id.asc&limit=2&offset=4',
    ])
    assert.deepEqual(result, dataset)
  })

  it('quiet-hours expired check skips error_log for already-sent/dismissed windows and dedupes genuinely expired unsent logs', async () => {
    const sampleGame = {
      id: 'fixture-epic-expired-1',
      namespace: 'fixture-ns',
      title: 'Sea of Stars: Sunset Edition',
      description: 'Fixture free game',
      slug: 'sea-of-stars-sunset-edition',
      image: 'https://example.com/sea-of-stars.jpg',
      startDate: '2026-12-24T16:00:00.000Z',
      endDate: '2026-12-25T16:00:00.000Z',
      worth: null,
    }
    const fixtureEpic = JSON.stringify({
      generatedAt: '2026-12-25T10:00:00.000Z',
      source: 'Epic Games Store',
      current: [sampleGame],
      upcoming: [],
    })
    const fixtureGp = JSON.stringify({ generatedAt: '2026-12-25T10:00:00.000Z', games: [] })
    const fixtureItad = JSON.stringify({ generatedAt: '2026-12-25T10:00:00.000Z', deals: [], free: [] })

    const origReadFile = fs.promises.readFile.bind(fs.promises)
    const readFileMock = mock.method(fs.promises, 'readFile', async (filePath, encoding) => {
      const str = String(filePath)
      if (str.endsWith('epic-free-games.json')) return fixtureEpic
      if (str.endsWith('gamerpower-free-games.json')) return fixtureGp
      if (str.endsWith('itad-deals.json')) return fixtureItad
      return origReadFile(filePath, encoding)
    })

    try {
      const endMs = Date.parse(sampleGame.endDate)
      const nowMs = endMs + 60 * 60 * 1000 // 1h after Epic game expired
      const startIso = new Date(sampleGame.startDate).toISOString()
      const slugKey = `title:${freeGameMergeKey(sampleGame.title)}`

      // 1. Dismissed -> 0 error_log rows
      const dismissedRun = await runSenderOnce({
        initialDb: {
          notification_settings: [
            {
              user_id: 'u-dis',
              enabled: true,
              mode: 'all',
              timezone: 'UTC',
              quiet_enabled: true,
              quiet_start: '00:00',
              quiet_end: '23:59',
            },
          ],
          telegram_connections: [{ user_id: 'u-dis', chat_id: '101', active: true, telegram_bot: 'main' }],
          saved_games: [],
          sent_alerts: [],
          dismissed_free_alerts: [{ user_id: 'u-dis', game_key: slugKey, window_start: startIso }],
          free_game_windows: [],
        },
        nowMs,
      })
      const disExpiredLogs = dismissedRun.db.error_log.filter((e) => e.message.includes(slugKey))
      assert.equal(disExpiredLogs.length, 0)

      // 2. Two users with unsent expired window -> logs at most once per run
      const unsentRun = await runSenderOnce({
        initialDb: {
          notification_settings: [
            {
              user_id: 'u-1',
              enabled: true,
              mode: 'all',
              timezone: 'UTC',
              quiet_enabled: true,
              quiet_start: '00:00',
              quiet_end: '23:59',
            },
            {
              user_id: 'u-2',
              enabled: true,
              mode: 'all',
              timezone: 'UTC',
              quiet_enabled: true,
              quiet_start: '00:00',
              quiet_end: '23:59',
            },
          ],
          telegram_connections: [
            { user_id: 'u-1', chat_id: '101', active: true, telegram_bot: 'main' },
            { user_id: 'u-2', chat_id: '102', active: true, telegram_bot: 'main' },
          ],
          saved_games: [],
          sent_alerts: [],
          dismissed_free_alerts: [],
          free_game_windows: [],
        },
        nowMs,
      })
      const unsentExpiredLogs = unsentRun.db.error_log.filter((e) => e.message.includes(slugKey))
      assert.equal(unsentExpiredLogs.length, 1)
    } finally {
      readFileMock.mock.restore()
    }
  })
})
