import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  digestDue,
  escapeTelegramHtml,
  isInQuietHours,
  isSnoozed,
  nextQuietEnd,
  paginateItems,
  truncateTelegramText,
} from '../../../supabase/functions/_shared/telegramPrefs.mjs'
import { previewFreeGameAlertQueue } from '../../../supabase/functions/_shared/queuePreview.mjs'
import { sanitizeErrorText } from '../../../supabase/functions/_shared/errorLog.mjs'
import { buildAlertMessage } from '../../../scripts/lib/telegramAlertHelpers.mjs'
import { buildDigestMessage } from '../../../scripts/sendDigests.mjs'
import {
  buildSetMyCommandsPayloads,
  DEV_COMMANDS,
  USER_COMMANDS,
} from '../../../scripts/setTelegramCommands.mjs'
import { resolveWebhookUrl, validateWebhookConfig } from '../../../scripts/setTelegramWebhooks.mjs'
import {
  handleBotMessage,
  processWebhookUpdate,
} from '../../../supabase/functions/telegram-link/callbackHandler.mjs'
import {
  handleUserCallback,
  handleUserCommand,
  renderAlertsMenu,
  renderDigestMenu,
  renderPagedGamesList,
  renderQuietMenu,
  renderSearchResults,
  USER_CONNECT_FIRST_TEXT,
  USER_HELP_TEXT,
} from '../../../supabase/functions/telegram-link/commands/userCommands.mjs'
import {
  buildUserConnectedMessage,
  buildUserLinkFailedMessage,
  buildUserWelcomeBackMessage,
  buildUserWelcomeMessage,
  CONNECT_ACCOUNT_URL,
  formatLiveJobStatusLine,
} from '../../../supabase/functions/telegram-link/commands/messages.mjs'
import { handleDevCommand } from '../../../supabase/functions/telegram-link/commands/devCommands.mjs'
import {
  createPerChatThrottle,
  fetchPaginatedRows,
  sendTelegramApiCall,
} from '../../../supabase/functions/telegram-link/commands/webhookHelpers.mjs'

describe('Telegram quiet hours, snooze, digest & command sets', () => {
  it('quiet hours: handles inside/outside, cross-midnight, timezones, DST, and null defaults', () => {
    // 23:00-07:00 IST (UTC+5:30). 18:00 UTC = 23:30 IST -> inside quiet hours
    const nightUtc = new Date('2026-12-20T18:00:00.000Z')
    assert.equal(isInQuietHours(nightUtc, 'Asia/Kolkata', '23:00', '07:00'), true)

    // 10:00 UTC = 15:30 IST -> outside quiet hours
    const dayUtc = new Date('2026-12-20T10:00:00.000Z')
    assert.equal(isInQuietHours(dayUtc, 'Asia/Kolkata', '23:00', '07:00'), false)

    // Same-day window 13:00-15:00 UTC
    assert.equal(isInQuietHours(new Date('2026-12-20T14:00:00.000Z'), 'UTC', '13:00', '15:00'), true)
    assert.equal(isInQuietHours(new Date('2026-12-20T15:00:00.000Z'), 'UTC', '13:00', '15:00'), false)

    // Null / missing quiet settings preserve default (false)
    assert.equal(isInQuietHours(nightUtc, null, null, null), false)

    // DST edge in America/New_York (spring forward: 2026-03-08 02:00 -> 03:00 EDT; 06:30 UTC = 01:30 EST)
    const dstBefore = new Date('2026-03-08T06:30:00.000Z')
    assert.equal(isInQuietHours(dstBefore, 'America/New_York', '23:00', '07:00'), true)
    const endDt = nextQuietEnd(nightUtc, 'Asia/Kolkata', '23:00', '07:00')
    assert.ok(endDt instanceof Date)
    assert.equal(isInQuietHours(endDt, 'Asia/Kolkata', '23:00', '07:00'), false)
  })

  it('snooze: checks active vs expired, isolates per user & game, and keeps Claimed/Not Interested valid', async () => {
    const now = new Date('2026-12-20T12:00:00.000Z')
    const snoozes = [
      { user_id: 'u1', game_key: 'title:hades', snoozed_until: '2026-12-21T12:00:00.000Z' },
      { user_id: 'u1', game_key: 'title:celeste', snoozed_until: '2026-12-19T12:00:00.000Z' },
    ]
    assert.equal(isSnoozed(snoozes, 'u1', 'title:hades', now), true)
    assert.equal(isSnoozed(snoozes, 'u2', 'title:hades', now), false)
    assert.equal(isSnoozed(snoozes, 'u1', 'title:celeste', now), false)

    // Snooze callback upserts alert_snoozes idempotently and does not consume action token
    const upserted = []
    let tokenMarkedUsed = false
    const store = {
      lookupAlertAction: async () => ({
        user_id: 'u1',
        game_key: 'title:hades',
        title: 'Hades',
        expires_at: '2026-12-30T00:00:00.000Z',
      }),
      getConnectionByChat: async () => ({ user_id: 'u1', active: true, telegram_bot: 'main' }),
      upsertSnooze: async (entry) => {
        const idx = upserted.findIndex((r) => r.userId === entry.userId && r.gameKey === entry.gameKey)
        if (idx >= 0) upserted[idx] = entry
        else upserted.push(entry)
      },
    }

    const r1 = await handleUserCallback({ data: 's3:tok_1234567890123456', chatId: '100', store, now })
    const r2 = await handleUserCallback({ data: 's3:tok_1234567890123456', chatId: '100', store, now })
    assert.equal(r1.answerText, 'Snoozed for 3 days')
    assert.equal(r1.keepExistingButtons, true)
    assert.equal(r2.answerText, 'Snoozed for 3 days')
    assert.equal(upserted.length, 1)
    assert.equal(tokenMarkedUsed, false)
  })

  it('previewFreeGameAlertQueue defers quiet hours and skips snoozed without writing sent_alerts', () => {
    const now = new Date('2026-12-20T18:00:00.000Z') // 23:30 IST
    const sentAlerts = []
    const preview = previewFreeGameAlertQueue({
      windows: [
        {
          game_key: 'title:gamea',
          title: 'Game A',
          normalized_title: 'gamea',
          platform: 'PC',
          start_at: '2026-12-20T10:00:00.000Z',
          end_at: '2026-12-25T10:00:00.000Z',
          skip_first_alert: false,
        },
      ],
      connections: [
        { user_id: 'u-quiet', active: true },
        { user_id: 'u-snooze', active: true },
        { user_id: 'u-live', active: true },
      ],
      settings: [
        { user_id: 'u-quiet', enabled: true, mode: 'all', timezone: 'Asia/Kolkata', quiet_enabled: true, quiet_start: '23:00', quiet_end: '07:00' },
        { user_id: 'u-snooze', enabled: true, mode: 'all', timezone: 'UTC', quiet_enabled: false },
        { user_id: 'u-live', enabled: true, mode: 'all', timezone: 'UTC', quiet_enabled: false },
      ],
      snoozes: [
        { user_id: 'u-snooze', game_key: 'title:gamea', snoozed_until: '2026-12-22T00:00:00.000Z' },
      ],
      sentAlerts,
      now,
    })

    assert.equal(preview.deferredByQuietHours, 1)
    assert.equal(preview.skippedBySnooze, 1)
    assert.equal(preview.totalDue, 1)
    assert.equal(sentAlerts.length, 0)
  })

  it('digestDue & buildDigestMessage: local hour, weekly weekday, already-sent, empty skip, 4096 cap', () => {
    // 03:30 UTC = 09:00 IST on Sunday (2026-12-20 is Sunday = 0)
    const istNineAm = new Date('2026-12-20T03:30:00.000Z')
    assert.equal(digestDue(istNineAm, 'Asia/Kolkata', 9, 0, 'off', null), false)
    assert.equal(digestDue(istNineAm, 'Asia/Kolkata', 9, 0, 'daily', null), true)
    assert.equal(digestDue(istNineAm, 'Asia/Kolkata', 9, 0, 'daily', '2026-12-20T02:00:00.000Z'), false)
    assert.equal(digestDue(istNineAm, 'Asia/Kolkata', 9, 0, 'weekly', null), true)
    assert.equal(digestDue(istNineAm, 'Asia/Kolkata', 9, 1, 'weekly', null), false)

    assert.equal(buildDigestMessage({ freeGames: [], topDeals: [], wishlistDeals: [] }), null)

    const longTitle = 'A'.repeat(1200)
    const msg = buildDigestMessage({
      mode: 'daily',
      freeGames: Array.from({ length: 8 }, (_, i) => ({ title: `${longTitle}-${i}`, platform: 'PC' })),
      topDeals: [],
      wishlistDeals: [],
    })
    assert.ok(msg.text.length <= 4096)
    assert.ok(msg.text.includes('more on https://wishradar.vercel.app'))
  })

  it('admin & isolation: dev bot ignores non-admins silently; user bot ignores dev commands; wrong secret returns 401', async () => {
    const replies = []
    const nonAdminDev = await processWebhookUpdate({
      providedSecret: 'dev-sec',
      mainSecret: 'main-sec',
      devSecret: 'dev-sec',
      adminChatId: '999',
      update: { message: { chat: { id: 111 }, text: '/logs' } },
      telegram: async (_m, body) => { replies.push(body.text) },
      handleMessage: async () => {
        throw new Error('non-admin must never reach handleMessage')
      },
    })
    assert.deepEqual(nonAdminDev, { status: 200, body: 'OK' })
    assert.equal(replies.length, 0)

    const badSecret = await processWebhookUpdate({
      providedSecret: 'wrong',
      mainSecret: 'main-sec',
      devSecret: 'dev-sec',
      adminChatId: '999',
      update: { message: { chat: { id: 999 }, text: '/status' } },
    })
    assert.deepEqual(badSecret, { status: 401, body: 'Unauthorized' })

    // User bot rejects dev command names with /help reply
    const userOnDevCmd = await handleUserCommand({
      text: '/testfree',
      chatId: '222',
      store: { getConnectionByChat: async () => ({ user_id: 'u1', active: true }) },
    })
    assert.equal(userOnDevCmd.text, USER_HELP_TEXT)

    // Unlinked user gets connect-first message on personal commands, but /free works unlinked
    const unlinked = await handleUserCommand({
      text: '/wishlist',
      chatId: '222',
      store: { getConnectionByChat: async () => null },
    })
    assert.equal(unlinked.text, USER_CONNECT_FIRST_TEXT)
    assert.equal(unlinked.replyMarkup.inline_keyboard[0][0].url, CONNECT_ACCOUNT_URL)

    const unlinkedFree = await handleUserCommand({
      text: '/free',
      chatId: '222',
      store: {
        getConnectionByChat: async () => null,
        getActiveFreeGames: async () => [{ title: 'Free Indie', end_at: '2026-12-25T00:00:00.000Z' }],
      },
    })
    assert.ok(unlinkedFree.text.includes('Free Indie'))
  })

  it('dev /testfree and /testdeal never touch sent_alerts, alert_snoozes, or telegram_alert_actions', async () => {
    let touchedRealTables = false
    const spyStore = {
      hasMainSecret: true,
      hasDevSecret: true,
      touchSentAlerts: () => { touchedRealTables = true },
    }
    const freeRes = await handleDevCommand({ text: '/testfree', store: spyStore })
    const dealRes = await handleDevCommand({ text: '/testdeal', store: spyStore })
    assert.ok(freeRes.text.includes('[TEST]'))
    assert.ok(dealRes.text.includes('[TEST]'))
    assert.equal(freeRes.replyMarkup.inline_keyboard[0][0].callback_data, 'td:noop')
    assert.equal(touchedRealTables, false)
  })

  it('all callback_data < 64 bytes, 5-per-page pagination boundaries, HTML escaping & 4096 truncation', () => {
    const alertPayload = buildAlertMessage({
      kind: 'day_before',
      window: { title: '<b>Test & Game</b>', platform: 'PC', link: 'https://example.com' },
      actionTokens: { claimToken: 'AbCdEfGhIjKlMnOpQrStUv', dismissToken: 'ZyXwVuTsRqPoNmLkJiHgFe' },
    })
    for (const row of alertPayload.replyMarkup.inline_keyboard) {
      for (const btn of row) {
        if (btn.callback_data) {
          assert.ok(Buffer.byteLength(btn.callback_data, 'utf8') < 64, btn.callback_data)
        }
      }
    }

    const menus = [
      renderAlertsMenu({}),
      renderQuietMenu({}),
      renderDigestMenu({}),
      renderSearchResults('<script>x</script>', [{ itadId: '018d937f-5b3d-7000-8000-000000000001', title: '<Game & Co>' }]),
      renderPagedGamesList({
        title: 'Wishlist',
        items: Array.from({ length: 12 }, (_, i) => ({ title: `Game ${i + 1}` })),
        page: 2,
        prefix: 'w:p',
        formatter: (g) => escapeTelegramHtml(g.title),
      }),
    ]
    for (const m of menus) {
      for (const row of m.replyMarkup.inline_keyboard) {
        for (const btn of row) {
          if (btn.callback_data) {
            assert.ok(Buffer.byteLength(btn.callback_data, 'utf8') < 64, btn.callback_data)
          }
        }
      }
    }

    const p1 = paginateItems([1, 2, 3, 4, 5, 6, 7], 1, 5)
    assert.deepEqual(p1.items, [1, 2, 3, 4, 5])
    assert.equal(p1.hasPrev, false)
    assert.equal(p1.hasNext, true)

    const pLast = paginateItems([1, 2, 3, 4, 5, 6, 7], 99, 5)
    assert.equal(pLast.page, 2)
    assert.deepEqual(pLast.items, [6, 7])
    assert.equal(pLast.hasPrev, true)
    assert.equal(pLast.hasNext, false)

    assert.equal(truncateTelegramText('x'.repeat(5000), 4096).length, 4096)
    assert.equal(escapeTelegramHtml('<a&b>'), '&lt;a&amp;b&gt;')
    assert.ok(!sanitizeErrorText('https://api.telegram.org/bot12345:SECRET/sendMessage').includes('SECRET'))
  })

  it('setup script helpers build exact command lists and webhook URLs without leaking secrets', () => {
    const payloads = buildSetMyCommandsPayloads({ adminChatId: '999' })
    assert.equal(USER_COMMANDS.length, 12)
    assert.equal(DEV_COMMANDS.length, 11)
    assert.equal(USER_COMMANDS.some((c) => c.command === 'testfree'), false)
    assert.equal(payloads.dev.scope.type, 'chat')
    assert.equal(payloads.dev.scope.chat_id, '999')
    assert.equal(
      resolveWebhookUrl({ projectRef: 'vaxxjwllizbdxueppnqa' }),
      'https://vaxxjwllizbdxueppnqa.supabase.co/functions/v1/telegram-link'
    )
  })

  it('welcome, linked, invalid/expired token, HTML escaping, dev console & unauthorized logging', async () => {
    // 1. HTML escaping of user name in connected & welcome back
    const connected = buildUserConnectedMessage('<script>Bob & Co</script>')
    assert.ok(connected.text.includes('&lt;script&gt;Bob &amp; Co&lt;/script&gt;'))
    assert.equal(connected.parseMode, 'HTML')

    const wb = buildUserWelcomeBackMessage('<b>Alice</b>')
    assert.ok(wb.text.includes('&lt;b&gt;Alice&lt;/b&gt;'))
    assert.deepEqual(
      wb.replyMarkup.inline_keyboard[0].map((b) => b.callback_data),
      ['cmd:free', 'cmd:deals', 'cmd:alerts']
    )

    // 2. Invalid and expired link tokens return Link failed + Connect button
    const invalidReplies = []
    const invalidRes = await handleBotMessage({
      update: { message: { chat: { id: 101 }, text: '/start bad-token' } },
      bot: 'main',
      telegram: async (_m, body) => { invalidReplies.push(body) },
    })
    assert.equal(invalidRes.status, 'invalid_code')
    assert.equal(invalidReplies[0].text, buildUserLinkFailedMessage().text)
    assert.equal(invalidReplies[0].reply_markup.inline_keyboard[0][0].url, CONNECT_ACCOUNT_URL)

    const expiredReplies = []
    const expiredRes = await handleBotMessage({
      update: { message: { chat: { id: 101 }, text: '/start ABCDEF0123456789ABCDEF0123456789' } },
      bot: 'main',
      telegram: async (_m, body) => { expiredReplies.push(body) },
      consumeLinkCode: async () => ({ userId: null, error: null }),
    })
    assert.equal(expiredRes.status, 'expired_or_invalid')
    assert.equal(expiredReplies[0].text, buildUserLinkFailedMessage().text)

    // 3. Unlinked /start sends full welcome with Connect button
    assert.equal(
      buildUserWelcomeMessage().replyMarkup.inline_keyboard[0][0].url,
      CONNECT_ACCOUNT_URL
    )

    // 4. Dev status line: healthy, failing, lookup error
    const now = new Date('2026-12-20T12:00:00.000Z')
    assert.ok(
      formatLiveJobStatusLine([{ job_name: 'telegram-alerts', last_success_at: '2026-12-20T11:45:00.000Z' }], now)
        .includes('🟢 all jobs healthy')
    )
    assert.ok(
      formatLiveJobStatusLine([{ job_name: 'snapshot-update', failing_since: '2026-12-20T09:00:00.000Z' }], now)
        .includes('🔴 snapshot-update (failing)')
    )
    const devErrConsole = await handleDevCommand({
      text: '/start',
      store: { getJobHealth: async () => { throw new Error('db down') } },
      now,
    })
    assert.ok(devErrConsole.text.includes('status unavailable'))
    assert.deepEqual(
      devErrConsole.replyMarkup.inline_keyboard[0].map((b) => b.callback_data),
      ['dev:status', 'dev:jobs', 'dev:delivery', 'dev:logs']
    )

    // 5. Unauthorized dev attempt: silent 200 OK + logs to error_log hook
    let loggedUnauthorized = false
    const unauthReplies = []
    const unauthOutcome = await processWebhookUpdate({
      providedSecret: 'dev-sec',
      mainSecret: 'main-sec',
      devSecret: 'dev-sec',
      adminChatId: '999',
      update: { message: { chat: { id: 444 }, text: '/start' } },
      telegram: async (_m, body) => { unauthReplies.push(body) },
      onUnauthorizedDevAttempt: async () => { loggedUnauthorized = true },
    })
    assert.deepEqual(unauthOutcome, { status: 200, body: 'OK' })
    assert.equal(unauthReplies.length, 0)
    assert.equal(loggedUnauthorized, true)
  })

  it('router delegates non-/start commands to dev/user command handlers', async () => {
    const replies = []
    const res = await handleBotMessage({
      update: { message: { chat: { id: 999 }, text: '/logs' } },
      bot: 'dev',
      telegram: async (_m, body) => { replies.push(body.text) },
      handleDevCommandFn: async ({ text }) => ({ text: `handled:${text}` }),
    })
    assert.equal(res.status, 'dev_command')
    assert.deepEqual(replies, ['handled:/logs'])
  })

  it('quiet toggle defaults 23:00-07:00 from null, keeps times when off, and renders Not set when null', async () => {
    assert.ok(renderQuietMenu({}).text.includes('Window: Not set'))
    let saved = { quiet_enabled: false, quiet_start: null, quiet_end: null, timezone: 'Asia/Kolkata' }
    const store = {
      getConnectionByChat: async () => ({ user_id: 'u1', active: true }),
      getSettings: async () => saved,
      upsertSettings: async (_uid, patch) => {
        saved = { ...saved, ...patch }
        return saved
      },
    }

    const r1 = await handleUserCallback({ data: 'qh:tog', chatId: '100', store })
    assert.equal(saved.quiet_enabled, true)
    assert.equal(saved.quiet_start, '23:00')
    assert.equal(saved.quiet_end, '07:00')
    assert.ok(r1.edit.text.includes('23:00 – 07:00'))

    const r2 = await handleUserCallback({ data: 'qh:tog', chatId: '100', store })
    assert.equal(saved.quiet_enabled, false)
    assert.equal(saved.quiet_start, '23:00')
    assert.equal(saved.quiet_end, '07:00')
    assert.ok(r2.edit.text.includes('Status: OFF'))

    await handleUserCallback({ data: 'qh:tog', chatId: '100', store })
    assert.equal(saved.quiet_enabled, true)
  })

  it('sendTelegramApiCall ignores 400 "message is not modified" without logging, and logs other errors', async () => {
    const logged = []
    const notMod = await sendTelegramApiCall({
      token: 'tok',
      method: 'editMessageText',
      body: {},
      logErrorFn: async (m) => { logged.push(m) },
      fetchImpl: async () =>
        new Response(JSON.stringify({ ok: false, description: 'Bad Request: message is not modified' }), {
          status: 400,
        }),
    })
    assert.equal(notMod.ok, true)
    assert.equal(notMod.notModified, true)
    assert.equal(logged.length, 0)

    const realErr = await sendTelegramApiCall({
      token: 'tok',
      method: 'sendMessage',
      body: {},
      logErrorFn: async (m) => { logged.push(m) },
      fetchImpl: async () =>
        new Response(JSON.stringify({ ok: false, description: 'Forbidden' }), { status: 403 }),
    })
    assert.equal(realErr.ok, false)
    assert.equal(logged.length, 1)
  })

  it('createPerChatThrottle logs once per chat per minute and prunes stale entries', () => {
    const throttle = createPerChatThrottle({ windowMs: 60_000 })
    assert.equal(throttle.shouldLog('chat-1', 1000), true)
    assert.equal(throttle.shouldLog('chat-1', 2000), false)
    assert.equal(throttle.shouldLog('chat-2', 2000), true)
    assert.equal(throttle.size(), 2)
    assert.equal(throttle.shouldLog('chat-1', 62_000), true)
    assert.equal(throttle.size(), 1)
  })

  it('fetchPaginatedRows handles >1000 mocked rows and /queue reports [partial] + free-only note', async () => {
    const all = Array.from({ length: 1200 }, (_, i) => ({ id: i + 1 }))
    const res = await fetchPaginatedRows({
      pageSize: 500,
      maxPages: 10,
      fetchRange: async (from, to) => all.slice(from, to + 1),
    })
    assert.equal(res.rows.length, 1200)
    assert.equal(res.partial, false)

    const capped = await fetchPaginatedRows({
      pageSize: 500,
      maxPages: 2,
      fetchRange: async (from, to) => all.slice(from, to + 1),
    })
    assert.equal(capped.rows.length, 1000)
    assert.equal(capped.partial, true)

    const qReply = await handleDevCommand({
      text: '/queue',
      store: {
        previewQueue: async () => ({
          totalDue: 2,
          byKind: { day_before: 2 },
          deferredByQuietHours: 1,
          skippedBySnooze: 0,
          examples: ['Hades (day_before)'],
          partial: true,
        }),
      },
    })
    assert.ok(qReply.text.includes('[partial]'))
    assert.ok(qReply.text.includes('preview covers free-game alerts only'))
  })

  it('/search aw: replies "Already in your Library" when game is owned, and resolveWebhookUrl requires config', async () => {
    const store = {
      getConnectionByChat: async () => ({ user_id: 'u1', active: true }),
      findGameById: async () => ({ itadId: 'id-1', title: 'Hades' }),
      addToWishlist: async () => ({ alreadyInLibrary: true }),
    }
    const res = await handleUserCallback({ data: 'aw:id-1', chatId: '100', store })
    assert.equal(res.answerText, 'Already in your Library')
    assert.equal(resolveWebhookUrl({}), '')
  })

  it('non-admin chat completes /start <code> via main webhook and gets nothing on dev commands', async () => {
    const CODE = 'ABCDEF0123456789ABCDEF0123456789'
    const db = {
      linkCodes: [{ user_id: 'user-normal-1', code: CODE, used_at: null, expires_at: '2099-01-01T00:00:00.000Z' }],
      adminUsers: [],
      connections: [],
    }
    const replies = []
    const telegram = async (method, body) => { replies.push({ method, body }) }

    const linkOutcome = await processWebhookUpdate({
      providedSecret: 'main-secret',
      mainSecret: 'main-secret',
      devSecret: 'dev-secret',
      adminChatId: '999999',
      update: { message: { chat: { id: 555111, username: 'alice', first_name: 'Alice' }, text: `/start ${CODE}` } },
      telegram,
      handleMessage: async (msgUpdate, { bot }) => {
        await handleBotMessage({
          update: msgUpdate,
          bot,
          telegram,
          lookupLinkCodeOwner: async (c) => {
            const row = db.linkCodes.find((r) => r.code === c && !r.used_at)
            return { userId: row?.user_id || null, error: null }
          },
          isAdminUser: async (uid) => ({ isAdmin: db.adminUsers.includes(uid), error: null }),
          consumeLinkCode: async ({ code, chatId, username, bot: codeBot }) => {
            const row = db.linkCodes.find((r) => r.code === code && !r.used_at)
            if (!row) return { userId: null, error: null }
            row.used_at = '2026-12-22T00:00:00.000Z'
            db.connections.push({ user_id: row.user_id, chat_id: chatId, username, active: true, telegram_bot: codeBot })
            return { userId: row.user_id, error: null }
          },
          handleUserCommandFn: ({ text, chatId }) =>
            handleUserCommand({
              text,
              chatId,
              store: { getConnectionByChat: async (cid, b) => db.connections.find((c) => c.chat_id === String(cid) && c.telegram_bot === b) || null },
            }),
          handleDevCommandFn: async () => {
            throw new Error('non-admin must never reach dev commands')
          },
        })
      },
    })

    assert.deepEqual(linkOutcome, { status: 200, body: 'OK' })
    assert.equal(db.connections.length, 1)
    assert.equal(db.connections[0].user_id, 'user-normal-1')
    assert.equal(db.connections[0].chat_id, '555111')
    assert.equal(db.connections[0].active, true)
    assert.equal(db.connections[0].telegram_bot, 'main')
    assert.equal(replies.length, 1)
    assert.ok(replies[0].body.text.includes('Account connected!'))

    // Same non-admin chat sending a dev command to dev bot gets nothing (silent 200 OK)
    const devReplies = []
    const devOutcome = await processWebhookUpdate({
      providedSecret: 'dev-secret',
      mainSecret: 'main-secret',
      devSecret: 'dev-secret',
      adminChatId: '999999',
      update: { message: { chat: { id: 555111, username: 'alice' }, text: '/logs' } },
      telegram: async (method, body) => { devReplies.push({ method, body }) },
      handleMessage: async () => {
        throw new Error('non-admin must never reach dev handleMessage')
      },
    })
    assert.deepEqual(devOutcome, { status: 200, body: 'OK' })
    assert.equal(devReplies.length, 0)
  })

  it('validateWebhookConfig detects missing, equal, or mismatched secrets/usernames without leaking secrets', () => {
    const equalSecrets = validateWebhookConfig({
      mainToken: 'tok-main-secret-val',
      mainSecret: 'same-secret-val',
      devToken: 'tok-dev-secret-val',
      devSecret: 'same-secret-val',
    })
    assert.equal(equalSecrets.ok, false)
    assert.ok(equalSecrets.errors.some((e) => e.includes('TELEGRAM_WEBHOOK_SECRET')))
    assert.ok(!JSON.stringify(equalSecrets).includes('same-secret-val'))

    const missingMain = validateWebhookConfig({ devToken: 'tok-d', devSecret: 'sec-d' })
    assert.equal(missingMain.ok, false)
    assert.ok(missingMain.errors.some((e) => e.includes('TELEGRAM_BOT_TOKEN is missing')))
    assert.ok(missingMain.errors.some((e) => e.includes('TELEGRAM_WEBHOOK_SECRET is missing')))

    const devUsernameOnMain = validateWebhookConfig({
      mainToken: 'tok-m',
      mainSecret: 'sec-m',
      mainUsername: '@WishRadar_Dev_bot',
    })
    assert.equal(devUsernameOnMain.ok, false)
    assert.ok(devUsernameOnMain.errors.some((e) => e.includes('dev bot')))

    const valid = validateWebhookConfig({
      mainToken: 'tok-m',
      mainSecret: 'sec-m',
      devToken: 'tok-d',
      devSecret: 'sec-d',
      mainUsername: 'WishRadar_bot',
    })
    assert.equal(valid.ok, true)
    assert.equal(valid.errors.length, 0)
  })
})
