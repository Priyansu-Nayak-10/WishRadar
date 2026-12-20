import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  formatIstTimestamp,
  runHealthCheck,
  selectHealthCheckToken,
  timingSafeEqual,
} from '../../../supabase/functions/health-check/healthCheckCore.mjs'

function createInMemoryHealthEnv(initialRows = []) {
  const rows = structuredClone(initialRows)
  const sentMessages = []
  let nextSendShouldFail = false

  return {
    rows,
    sentMessages,
    setNextSendFail(val) {
      nextSendShouldFail = Boolean(val)
    },
    readJobs: async () => structuredClone(rows),
    updateJob: async (jobName, patch) => {
      const idx = rows.findIndex((r) => r.job_name === jobName)
      assert.ok(idx >= 0, `Expected job ${jobName} in job_health`)
      rows[idx] = { ...rows[idx], ...patch }
    },
    sendTelegram: async ({ chatId, text }) => {
      if (nextSendShouldFail) {
        return { ok: false, status: 500 }
      }
      sentMessages.push({ chatId, text })
      return { ok: true }
    },
  }
}

describe('health-check Edge Function core', () => {
  const SECRET = 'test-health-secret'
  const ADMIN_CHAT = '999999'

  it('rejects missing or wrong X-Health-Check-Secret with 401 and sends nothing', async () => {
    const env = createInMemoryHealthEnv([
      {
        job_name: 'snapshot-update',
        last_success_at: '2026-12-15T00:00:00.000Z',
        failing_since: null,
        last_warned_at: null,
      },
    ])

    const resMissing = await runHealthCheck({
      providedSecret: null,
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: new Date('2026-12-15T06:00:00.000Z'),
    })
    assert.equal(resMissing.status, 401)
    assert.equal(env.sentMessages.length, 0)

    const resWrong = await runHealthCheck({
      providedSecret: 'wrong-secret',
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: new Date('2026-12-15T06:00:00.000Z'),
    })
    assert.equal(resWrong.status, 401)
    assert.equal(env.sentMessages.length, 0)
  })

  it('does nothing when all jobs are healthy (<= 2 hours)', async () => {
    const env = createInMemoryHealthEnv([
      {
        job_name: 'snapshot-update',
        last_success_at: '2026-12-15T04:30:00.000Z',
        failing_since: null,
        last_warned_at: null,
      },
      {
        job_name: 'telegram-alerts',
        last_success_at: '2026-12-15T05:00:00.000Z',
        failing_since: null,
        last_warned_at: null,
      },
    ])

    const res = await runHealthCheck({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: new Date('2026-12-15T06:00:00.000Z'),
    })

    assert.equal(res.status, 200)
    assert.equal(env.sentMessages.length, 0)
    assert.deepEqual(
      res.body.results.map((r) => r.action),
      ['healthy', 'healthy']
    )
  })

  it('warns once on stale (> 2h) with IST timestamp, suppresses repeat < 24h, reminds at 24h, and recovers when job updates only last_success_at and updated_at', async () => {
    const lastSuccess = '2026-12-15T00:00:00.000Z'
    const env = createInMemoryHealthEnv([
      {
        job_name: 'snapshot-update',
        last_success_at: lastSuccess,
        failing_since: null,
        last_warned_at: null,
        updated_at: lastSuccess,
      },
    ])

    // 1. Stale at +2h01m -> first warning
    const tWarn = new Date('2026-12-15T02:01:00.000Z')
    const r1 = await runHealthCheck({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: tWarn,
    })
    assert.equal(r1.status, 200)
    assert.equal(env.sentMessages.length, 1)
    assert.match(env.sentMessages[0].text, /JOB STALE WARNING: snapshot-update/)
    assert.ok(env.sentMessages[0].text.includes(formatIstTimestamp(lastSuccess)))
    assert.equal(env.rows[0].failing_since, tWarn.toISOString())
    assert.equal(env.rows[0].last_warned_at, tWarn.toISOString())

    // 2. Repeat check 6 hours later -> no repeat warning
    const r2 = await runHealthCheck({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: new Date('2026-12-15T08:01:00.000Z'),
    })
    assert.equal(r2.status, 200)
    assert.equal(env.sentMessages.length, 1)
    assert.equal(r2.body.results[0].action, 'stale_suppressed')

    // 3. 24 hours after first warning -> one 24h reminder
    const tRemind = new Date('2026-12-16T02:01:00.000Z')
    const r3 = await runHealthCheck({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: tRemind,
    })
    assert.equal(r3.status, 200)
    assert.equal(env.sentMessages.length, 2)
    assert.match(env.sentMessages[1].text, /STILL FAILING \(24h reminder\): snapshot-update/)
    assert.equal(env.rows[0].last_warned_at, tRemind.toISOString())

    // 4. Job succeeds and updates ONLY last_success_at and updated_at (failing_since remains set)
    const tSuccess = '2026-12-16T03:00:00.000Z'
    env.rows[0] = {
      ...env.rows[0],
      last_success_at: tSuccess,
      updated_at: tSuccess,
    }

    // 5. Health-check runs and sends ONE "recovered" message, clearing failing_since & last_warned_at
    const r4 = await runHealthCheck({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: new Date('2026-12-16T03:30:00.000Z'),
    })
    assert.equal(r4.status, 200)
    assert.equal(env.sentMessages.length, 3)
    assert.match(env.sentMessages[2].text, /RECOVERED: snapshot-update/)
    assert.equal(env.rows[0].failing_since, null)
    assert.equal(env.rows[0].last_warned_at, null)

    // 6. Subsequent check stays quiet
    const r5 = await runHealthCheck({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: new Date('2026-12-16T04:00:00.000Z'),
    })
    assert.equal(r5.status, 200)
    assert.equal(env.sentMessages.length, 3)
    assert.equal(r5.body.results[0].action, 'healthy')
  })

  it('retries on the next check when Telegram send fails (both warning and recovery)', async () => {
    const env = createInMemoryHealthEnv([
      {
        job_name: 'telegram-alerts',
        last_success_at: '2026-12-15T00:00:00.000Z',
        failing_since: null,
        last_warned_at: null,
      },
    ])

    // Telegram send fails on first stale check
    env.setNextSendFail(true)
    const r1 = await runHealthCheck({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: new Date('2026-12-15T03:00:00.000Z'),
    })
    assert.equal(r1.body.results[0].action, 'warn_send_failed')
    assert.equal(env.sentMessages.length, 0)
    assert.equal(env.rows[0].failing_since, null)
    assert.equal(env.rows[0].last_warned_at, null)

    // Next check succeeds -> sends warning now
    env.setNextSendFail(false)
    const tWarned = new Date('2026-12-15T03:30:00.000Z')
    const r2 = await runHealthCheck({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: tWarned,
    })
    assert.equal(r2.body.results[0].action, 'warned_first')
    assert.equal(env.sentMessages.length, 1)
    assert.equal(env.rows[0].failing_since, tWarned.toISOString())

    // Job recovers, but recovery Telegram send fails -> failing_since stays set
    env.rows[0].last_success_at = '2026-12-15T04:00:00.000Z'
    env.setNextSendFail(true)
    const r3 = await runHealthCheck({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: new Date('2026-12-15T04:30:00.000Z'),
    })
    assert.equal(r3.body.results[0].action, 'recovered_send_failed')
    assert.equal(env.rows[0].failing_since, tWarned.toISOString())

    // Next check succeeds -> sends recovery and clears failing_since
    env.setNextSendFail(false)
    const r4 = await runHealthCheck({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      adminChatId: ADMIN_CHAT,
      ...env,
      now: new Date('2026-12-15T05:00:00.000Z'),
    })
    assert.equal(r4.body.results[0].action, 'recovered_notified')
    assert.equal(env.sentMessages.length, 2)
    assert.match(env.sentMessages[1].text, /RECOVERED: telegram-alerts/)
    assert.equal(env.rows[0].failing_since, null)
  })

  it('prefers TELEGRAM_DEV_BOT_TOKEN with main fallback flag and uses timing-safe secret equality', () => {
    assert.deepEqual(
      selectHealthCheckToken({ devToken: 'dev-tok', mainToken: 'main-tok' }),
      { token: 'dev-tok', bot: 'dev', usedFallback: false }
    )
    assert.deepEqual(
      selectHealthCheckToken({ devToken: '', mainToken: 'main-tok' }),
      { token: 'main-tok', bot: 'main', usedFallback: true }
    )
    assert.deepEqual(
      selectHealthCheckToken({ devToken: '', mainToken: '' }),
      { token: null, bot: null, usedFallback: false }
    )
    assert.equal(timingSafeEqual('health-123', 'health-123'), true)
    assert.equal(timingSafeEqual('health-123', 'health-124'), false)
  })
})
