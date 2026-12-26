import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildAlertMessage,
  computeActionTokenExpiry,
  generateActionToken,
} from '../../../scripts/lib/telegramAlertHelpers.mjs'
import {
  buildAdminConnectPromptMessage,
  buildUserConnectedMessage,
  buildUserPausedMessage,
  buildUserWelcomeBackMessage,
  buildUserWelcomeMessage,
} from '../../../supabase/functions/telegram-link/commands/messages.mjs'
import {
  handleBotMessage,
  isAllowedDevUpdate,
  isDuplicateChatError,
  processWebhookUpdate,
  resolveBotFromSecret,
  timingSafeEqual,
} from '../../../supabase/functions/telegram-link/callbackHandler.mjs'

function createInMemoryCallbackEnv({
  tokens = [],
  connections = [],
  savedGames = [],
  dismissed = [],
  nowMs = Date.parse('2026-12-15T10:00:00.000Z'),
} = {}) {
  const db = {
    telegram_alert_actions: structuredClone(tokens),
    telegram_connections: structuredClone(connections),
    saved_games: structuredClone(savedGames),
    dismissed_free_alerts: structuredClone(dismissed),
  }
  const telegramCalls = []

  const normalize = (title) => String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '')
  const titleKey = (title) => String(title || '').trim().toLowerCase()

  // Mirrors public.consume_telegram_alert_action SQL function
  const consumeAction = async ({ token, chatId }) => {
    const rec = db.telegram_alert_actions.find((r) => r.token === token)
    if (!rec) return { status: 'unknown', action: null, title: null }

    const hasConn = db.telegram_connections.some(
      (c) => c.user_id === rec.user_id && c.chat_id === String(chatId) && c.active === true
    )
    if (!hasConn) return { status: 'wrong_chat', action: rec.action, title: rec.title }

    if (Date.parse(rec.expires_at) <= nowMs) {
      return { status: 'expired', action: rec.action, title: rec.title }
    }

    if (rec.used_at != null) {
      return { status: 'already_used', action: rec.action, title: rec.title }
    }

    const nowIso = new Date(nowMs).toISOString()
    for (const row of db.telegram_alert_actions) {
      if (
        row.user_id === rec.user_id &&
        row.game_key === rec.game_key &&
        row.window_start === rec.window_start &&
        row.used_at == null
      ) {
        row.used_at = nowIso
      }
    }

    if (rec.action === 'claim') {
      const tk = titleKey(rec.title)
      const nt = normalize(rec.title)
      const alreadyInLib = db.saved_games.some(
        (g) => g.user_id === rec.user_id && g.list_type === 'library' && titleKey(g.title) === tk
      )
      if (!alreadyInLib) {
        db.saved_games.push({
          user_id: rec.user_id,
          list_type: 'library',
          title: rec.title,
          platform: rec.platform || null,
          image: rec.image || null,
          source: rec.source || null,
        })
      }
      db.saved_games = db.saved_games.filter(
        (g) =>
          !(
            g.user_id === rec.user_id &&
            g.list_type === 'wishlist' &&
            (titleKey(g.title) === tk || normalize(g.title) === nt)
          )
      )
      const existingDis = db.dismissed_free_alerts.find(
        (d) =>
          d.user_id === rec.user_id &&
          d.game_key === rec.game_key &&
          d.window_start === rec.window_start
      )
      if (existingDis) existingDis.action = 'claim'
      else {
        db.dismissed_free_alerts.push({
          user_id: rec.user_id,
          game_key: rec.game_key,
          window_start: rec.window_start,
          action: 'claim',
        })
      }
    } else {
      const existingDis = db.dismissed_free_alerts.find(
        (d) =>
          d.user_id === rec.user_id &&
          d.game_key === rec.game_key &&
          d.window_start === rec.window_start
      )
      if (!existingDis) {
        db.dismissed_free_alerts.push({
          user_id: rec.user_id,
          game_key: rec.game_key,
          window_start: rec.window_start,
          action: 'dismiss',
        })
      }
    }

    return { status: 'ok', action: rec.action, title: rec.title }
  }

  const telegram = async (method, body) => {
    telegramCalls.push({ method, body })
  }

  return { db, telegramCalls, consumeAction, telegram }
}

describe('Telegram alert action buttons & callback_query handler', () => {
  const SECRET = 'webhook-secret-123'

  it('generates >=128-bit URL-safe tokens with callback_data < 64 bytes and adds action row to free-game alerts', () => {
    const claimToken = generateActionToken()
    const dismissToken = generateActionToken()
    assert.match(claimToken, /^[A-Za-z0-9_-]{22}$/)
    assert.match(dismissToken, /^[A-Za-z0-9_-]{22}$/)
    assert.notEqual(claimToken, dismissToken)
    assert.ok(Buffer.byteLength(`c:${claimToken}`, 'utf8') < 64)
    assert.ok(Buffer.byteLength(`n:${dismissToken}`, 'utf8') < 64)

    const msg = buildAlertMessage({
      kind: 'day_before',
      window: {
        title: 'Rulebound',
        store: 'itch.io',
        platform: 'PC',
        link: 'https://itch.io/rulebound',
        image: 'https://cdn.example/rulebound.jpg',
        end_at: '2026-12-31T23:59:00.000Z',
      },
      now: new Date('2026-12-15T10:00:00.000Z'),
      actionTokens: { claimToken, dismissToken },
    })

    assert.equal(msg.replyMarkup.inline_keyboard.length, 3)
    assert.deepEqual(
      msg.replyMarkup.inline_keyboard[0].map((b) => b.text),
      ['Claim now', 'Open WishRadar']
    )
    assert.deepEqual(msg.replyMarkup.inline_keyboard[1], [
      { text: 'I claimed it', callback_data: `c:${claimToken}` },
      { text: 'Not interested', callback_data: `n:${dismissToken}` },
    ])
    assert.deepEqual(msg.replyMarkup.inline_keyboard[2], [
      { text: 'Snooze 1d', callback_data: `s1:${claimToken}` },
      { text: 'Snooze 3d', callback_data: `s3:${claimToken}` },
      { text: 'Snooze 1w', callback_data: `s7:${claimToken}` },
    ])

    const expiry = computeActionTokenExpiry({
      window: { end_at: '2026-12-31T23:59:00.000Z' },
    })
    assert.equal(expiry, '2027-01-01T23:59:00.000Z')
  })

  it('rejects callback_query with missing or wrong webhook secret header with 401', async () => {
    const env = createInMemoryCallbackEnv()
    const update = {
      callback_query: {
        id: 'cb-1',
        from: { id: 111 },
        data: 'c:AAAAAAAAAAAAAAAAAAAAAA',
      },
    }

    const resMissing = await processWebhookUpdate({
      providedSecret: null,
      expectedSecret: SECRET,
      update,
      ...env,
    })
    assert.equal(resMissing.status, 401)
    assert.equal(env.telegramCalls.length, 0)

    const resWrong = await processWebhookUpdate({
      providedSecret: 'wrong-secret',
      expectedSecret: SECRET,
      update,
      ...env,
    })
    assert.equal(resWrong.status, 401)
    assert.equal(env.telegramCalls.length, 0)
  })

  it('claim: moves game from Wishlist to Library, records dismissal, answers callback, and edits caption', async () => {
    const claimToken = generateActionToken()
    const dismissToken = generateActionToken()
    const env = createInMemoryCallbackEnv({
      tokens: [
        {
          token: claimToken,
          user_id: 'user-1',
          game_key: 'title:rulebound',
          window_start: '2026-12-15T00:00:00.000Z',
          action: 'claim',
          title: 'Rulebound',
          platform: 'PC',
          image: 'https://cdn.example/r.jpg',
          source: 'GamerPower',
          expires_at: '2027-01-01T23:59:00.000Z',
          used_at: null,
        },
        {
          token: dismissToken,
          user_id: 'user-1',
          game_key: 'title:rulebound',
          window_start: '2026-12-15T00:00:00.000Z',
          action: 'dismiss',
          title: 'Rulebound',
          platform: 'PC',
          image: 'https://cdn.example/r.jpg',
          source: 'GamerPower',
          expires_at: '2027-01-01T23:59:00.000Z',
          used_at: null,
        },
      ],
      connections: [{ user_id: 'user-1', chat_id: '1001', active: true }],
      savedGames: [{ user_id: 'user-1', list_type: 'wishlist', title: 'Rulebound' }],
    })

    const res = await processWebhookUpdate({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      update: {
        callback_query: {
          id: 'cb-claim',
          from: { id: 1001 },
          data: `c:${claimToken}`,
          message: {
            message_id: 42,
            chat: { id: 1001 },
            caption: 'FREE NOW\nRulebound\nitch.io - PC',
          },
        },
      },
      ...env,
    })

    assert.equal(res.status, 200)
    assert.equal(env.db.saved_games.filter((g) => g.list_type === 'library').length, 1)
    assert.equal(env.db.saved_games.filter((g) => g.list_type === 'wishlist').length, 0)
    assert.equal(env.db.dismissed_free_alerts.length, 1)
    assert.equal(env.db.dismissed_free_alerts[0].action, 'claim')
    assert.ok(env.db.telegram_alert_actions.every((t) => t.used_at != null))
    assert.equal(env.telegramCalls[0].method, 'answerCallbackQuery')
    assert.equal(env.telegramCalls[1].method, 'editMessageCaption')
    assert.match(env.telegramCalls[1].body.caption, /Claimed - added to your Library/)
    assert.deepEqual(env.telegramCalls[1].body.reply_markup, { inline_keyboard: [] })
  })

  it('not interested: records dismissal without touching Wishlist, answers callback, and edits message', async () => {
    const dismissToken = generateActionToken()
    const env = createInMemoryCallbackEnv({
      tokens: [
        {
          token: dismissToken,
          user_id: 'user-1',
          game_key: 'title:rulebound',
          window_start: '2026-12-15T00:00:00.000Z',
          action: 'dismiss',
          title: 'Rulebound',
          platform: 'PC',
          expires_at: '2027-01-01T23:59:00.000Z',
          used_at: null,
        },
      ],
      connections: [{ user_id: 'user-1', chat_id: '1001', active: true }],
      savedGames: [{ user_id: 'user-1', list_type: 'wishlist', title: 'Rulebound' }],
    })

    const res = await processWebhookUpdate({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      update: {
        callback_query: {
          id: 'cb-dismiss',
          from: { id: 1001 },
          data: `n:${dismissToken}`,
          message: {
            message_id: 43,
            chat: { id: 1001 },
            text: 'FREE NOW\nRulebound',
          },
        },
      },
      ...env,
    })

    assert.equal(res.status, 200)
    // Wishlist MUST remain untouched so price-drop alerts still work
    assert.equal(env.db.saved_games.filter((g) => g.list_type === 'wishlist').length, 1)
    assert.equal(env.db.saved_games.filter((g) => g.list_type === 'library').length, 0)
    assert.equal(env.db.dismissed_free_alerts.length, 1)
    assert.equal(env.db.dismissed_free_alerts[0].action, 'dismiss')
    assert.equal(env.telegramCalls[0].method, 'answerCallbackQuery')
    assert.equal(env.telegramCalls[1].method, 'editMessageText')
    assert.match(env.telegramCalls[1].body.text, /Not interested/)
  })

  it('repeat press: second press changes nothing and still answers callback', async () => {
    const claimToken = generateActionToken()
    const env = createInMemoryCallbackEnv({
      tokens: [
        {
          token: claimToken,
          user_id: 'user-1',
          game_key: 'title:rulebound',
          window_start: '2026-12-15T00:00:00.000Z',
          action: 'claim',
          title: 'Rulebound',
          platform: 'PC',
          expires_at: '2027-01-01T23:59:00.000Z',
          used_at: null,
        },
      ],
      connections: [{ user_id: 'user-1', chat_id: '1001', active: true }],
    })

    const update = {
      callback_query: {
        id: 'cb-1',
        from: { id: 1001 },
        data: `c:${claimToken}`,
        message: { message_id: 44, chat: { id: 1001 }, caption: 'FREE NOW\nRulebound' },
      },
    }

    await processWebhookUpdate({ providedSecret: SECRET, expectedSecret: SECRET, update, ...env })
    env.telegramCalls.length = 0

    await processWebhookUpdate({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      update: { ...update, callback_query: { ...update.callback_query, id: 'cb-2' } },
      ...env,
    })

    assert.equal(env.db.saved_games.length, 1)
    assert.equal(env.telegramCalls[0].method, 'answerCallbackQuery')
    assert.equal(env.telegramCalls[0].body.text, 'Already updated.')
  })

  it('wrong chat, unknown token, expired window, and game already in Library', async () => {
    const validToken = generateActionToken()
    const expiredToken = generateActionToken()
    const alreadyLibToken = generateActionToken()

    const env = createInMemoryCallbackEnv({
      tokens: [
        {
          token: validToken,
          user_id: 'user-1',
          game_key: 'title:rulebound',
          window_start: '2026-12-15T00:00:00.000Z',
          action: 'claim',
          title: 'Rulebound',
          platform: 'PC',
          expires_at: '2027-01-01T23:59:00.000Z',
          used_at: null,
        },
        {
          token: expiredToken,
          user_id: 'user-1',
          game_key: 'title:oldgame',
          window_start: '2026-12-01T00:00:00.000Z',
          action: 'claim',
          title: 'Old Game',
          platform: 'PC',
          expires_at: '2026-12-10T00:00:00.000Z',
          used_at: null,
        },
        {
          token: alreadyLibToken,
          user_id: 'user-1',
          game_key: 'title:ownedgame',
          window_start: '2026-12-15T00:00:00.000Z',
          action: 'claim',
          title: 'Owned Game',
          platform: 'PC',
          expires_at: '2027-01-01T23:59:00.000Z',
          used_at: null,
        },
      ],
      connections: [{ user_id: 'user-1', chat_id: '1001', active: true }],
      savedGames: [{ user_id: 'user-1', list_type: 'library', title: 'Owned Game' }],
      nowMs: Date.parse('2026-12-15T10:00:00.000Z'),
    })

    // Wrong chat
    await processWebhookUpdate({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      update: {
        callback_query: {
          id: 'cb-wrong',
          from: { id: 9999 },
          data: `c:${validToken}`,
          message: { message_id: 50, chat: { id: 9999 }, caption: 'FREE NOW' },
        },
      },
      ...env,
    })
    assert.equal(env.db.saved_games.length, 1) // unchanged
    assert.equal(env.telegramCalls[0].method, 'answerCallbackQuery')
    assert.equal(env.telegramCalls.length, 1) // did NOT edit message

    // Unknown token
    env.telegramCalls.length = 0
    await processWebhookUpdate({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      update: {
        callback_query: {
          id: 'cb-unknown',
          from: { id: 1001 },
          data: 'c:ZZZZZZZZZZZZZZZZZZZZZZ',
          message: { message_id: 51, chat: { id: 1001 }, caption: 'FREE NOW' },
        },
      },
      ...env,
    })
    assert.equal(env.telegramCalls[0].method, 'answerCallbackQuery')
    assert.match(env.telegramCalls[0].body.text, /expired or is no longer valid/)

    // Expired window
    env.telegramCalls.length = 0
    await processWebhookUpdate({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      update: {
        callback_query: {
          id: 'cb-expired',
          from: { id: 1001 },
          data: `c:${expiredToken}`,
          message: { message_id: 52, chat: { id: 1001 }, caption: 'FREE NOW' },
        },
      },
      ...env,
    })
    assert.equal(env.telegramCalls[0].method, 'answerCallbackQuery')
    assert.match(env.telegramCalls[0].body.text, /expired or is no longer valid/)

    // Press after game left free_game_windows (validToken works purely from token row)
    env.telegramCalls.length = 0
    await processWebhookUpdate({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      update: {
        callback_query: {
          id: 'cb-left-table',
          from: { id: 1001 },
          data: `c:${validToken}`,
          message: { message_id: 53, chat: { id: 1001 }, caption: 'FREE NOW\nRulebound' },
        },
      },
      ...env,
    })
    assert.ok(env.db.saved_games.some((g) => g.title === 'Rulebound' && g.list_type === 'library'))

    // Game already in Library (no duplicate row, still records dismissal & edits message)
    env.telegramCalls.length = 0
    await processWebhookUpdate({
      providedSecret: SECRET,
      expectedSecret: SECRET,
      update: {
        callback_query: {
          id: 'cb-already-lib',
          from: { id: 1001 },
          data: `c:${alreadyLibToken}`,
          message: { message_id: 54, chat: { id: 1001 }, caption: 'FREE NOW\nOwned Game' },
        },
      },
      ...env,
    })
    assert.equal(
      env.db.saved_games.filter((g) => g.title === 'Owned Game' && g.list_type === 'library').length,
      1
    )
    assert.equal(env.telegramCalls[1].method, 'editMessageCaption')
  })

  it('detects main vs dev bot from X-Telegram-Bot-Api-Secret-Token and rejects empty/unknown secrets', () => {
    assert.equal(
      resolveBotFromSecret('main-sec', { mainSecret: 'main-sec', devSecret: 'dev-sec' }),
      'main'
    )
    assert.equal(
      resolveBotFromSecret('dev-sec', { mainSecret: 'main-sec', devSecret: 'dev-sec' }),
      'dev'
    )
    assert.equal(
      resolveBotFromSecret('', { mainSecret: '', devSecret: 'dev-sec' }),
      null
    )
    assert.equal(
      resolveBotFromSecret(null, { mainSecret: 'main-sec', devSecret: '' }),
      null
    )
    assert.equal(
      resolveBotFromSecret('wrong', { mainSecret: 'main-sec', devSecret: 'dev-sec' }),
      null
    )
  })

  it('guards dev-bot updates to ADMIN_TELEGRAM_CHAT_ID only', async () => {
    assert.equal(isAllowedDevUpdate({ message: { chat: { id: 999 } } }, '999'), true)
    assert.equal(isAllowedDevUpdate({ message: { chat: { id: 111 } } }, '999'), false)
    assert.equal(isAllowedDevUpdate({ message: { chat: { id: 999 } } }, ''), false)

    const env = createInMemoryCallbackEnv()
    let messageHandlerCalled = false
    const ignored = await processWebhookUpdate({
      providedSecret: 'dev-sec',
      mainSecret: 'main-sec',
      devSecret: 'dev-sec',
      adminChatId: '999',
      update: { message: { chat: { id: 111 }, text: '/start ABCD' } },
      consumeAction: env.consumeAction,
      telegram: env.telegram,
      handleMessage: async () => {
        messageHandlerCalled = true
      },
    })
    assert.deepEqual(ignored, { status: 200, body: 'OK' })
    assert.equal(messageHandlerCalled, false)
    assert.equal(env.telegramCalls.length, 0)

    const allowed = await processWebhookUpdate({
      providedSecret: 'dev-sec',
      mainSecret: 'main-sec',
      devSecret: 'dev-sec',
      adminChatId: '999',
      update: { message: { chat: { id: 999 }, text: '/start ABCD' } },
      consumeAction: env.consumeAction,
      telegram: env.telegram,
      handleMessage: async (_u, { bot }) => {
        messageHandlerCalled = bot === 'dev'
      },
    })
    assert.deepEqual(allowed, { status: 200, body: 'OK' })
    assert.equal(messageHandlerCalled, true)
  })

  it('uses timing-safe equality and detects duplicate chat errors', () => {
    assert.equal(timingSafeEqual('secret-abc', 'secret-abc'), true)
    assert.equal(timingSafeEqual('secret-abc', 'secret-abd'), false)
    assert.equal(timingSafeEqual('short', 'longer-secret'), false)
    assert.equal(timingSafeEqual('', ''), false)
    assert.equal(isDuplicateChatError({ code: '23505' }), true)
    assert.equal(isDuplicateChatError({ message: 'duplicate key value violates unique constraint' }), true)
    assert.equal(isDuplicateChatError({ message: 'network error' }), false)
  })

  it('handles /help and /stop commands on both bots', async () => {
    const replies = []
    const deactivated = []
    const telegram = async (_method, body) => { replies.push(body.text) }
    const deactivateConnection = async (arg) => {
      deactivated.push(arg)
      return { error: null }
    }

    const helpRes = await handleBotMessage({
      update: { message: { chat: { id: 123 }, text: '/help' } },
      bot: 'main',
      telegram,
      deactivateConnection,
    })
    assert.equal(helpRes.status, 'help')
    assert.ok(replies[0].includes('/stop'))

    const stopRes = await handleBotMessage({
      update: { message: { chat: { id: 123 }, text: '/stop' } },
      bot: 'dev',
      telegram,
      deactivateConnection,
    })
    assert.equal(stopRes.status, 'stopped')
    assert.deepEqual(deactivated, [{ chatId: '123', bot: 'dev' }])
    assert.ok(replies[1].includes('Alerts paused'))
  })

  it('rejects admin codes on main bot without consuming the code and explains duplicate chat (23505)', async () => {
    const code = 'ABCDEF0123456789ABCDEF0123456789'
    let consumed = false
    const replies = []
    const telegram = async (_method, body) => { replies.push(body.text) }

    const adminOnMain = await handleBotMessage({
      update: { message: { chat: { id: 555 }, text: `/start ${code}` } },
      bot: 'main',
      telegram,
      lookupLinkCodeOwner: async () => ({ userId: 'admin-1', error: null }),
      isAdminUser: async () => ({ isAdmin: true, error: null }),
      consumeLinkCode: async () => {
        consumed = true
        return { userId: 'admin-1', error: null }
      },
    })
    assert.equal(adminOnMain.status, 'rejected_admin_main')
    assert.equal(consumed, false)
    assert.equal(replies[0], 'This is an admin account. Please connect through the developer bot.')

    const normalOnDev = await handleBotMessage({
      update: { message: { chat: { id: 555 }, text: `/start ${code}` } },
      bot: 'dev',
      telegram,
      lookupLinkCodeOwner: async () => ({ userId: 'user-1', error: null }),
      isAdminUser: async () => ({ isAdmin: false, error: null }),
      consumeLinkCode: async () => {
        consumed = true
        return { userId: 'user-1', error: null }
      },
    })
    assert.equal(normalOnDev.status, 'rejected_non_admin_dev')
    assert.equal(consumed, false)
    assert.equal(replies[1], 'This bot is for testing only.')

    const dup = await handleBotMessage({
      update: { message: { chat: { id: 555 }, text: `/start ${code}` } },
      bot: 'main',
      telegram,
      lookupLinkCodeOwner: async () => ({ userId: 'user-2', error: null }),
      isAdminUser: async () => ({ isAdmin: false, error: null }),
      consumeLinkCode: async () => ({
        userId: null,
        error: { code: '23505', message: 'duplicate key value' },
      }),
    })
    assert.equal(dup.status, 'duplicate_chat')
    assert.equal(replies[2], 'This Telegram chat is already linked to another WishRadar account.')
  })

  it('bare /start on main bot replies with welcome-back HTML using website displayName when active = true', async () => {
    const replies = []
    const res = await handleBotMessage({
      update: { message: { chat: { id: 777, first_name: 'Alex' }, text: '/start' } },
      bot: 'main',
      telegram: async (_method, body) => { replies.push(body) },
      lookupConnectionStatus: async ({ chatId, bot: lookupBot }) => {
        assert.equal(chatId, '777')
        assert.equal(lookupBot, 'main')
        return { connection: { active: true }, displayName: 'WebsiteHunter', error: null }
      },
    })
    assert.equal(res.status, 'start_no_code')
    assert.equal(replies[0].text, buildUserWelcomeBackMessage('WebsiteHunter').text)
    assert.equal(replies[0].parse_mode, 'HTML')
  })

  it('bare /start on main bot replies with paused text when active = false', async () => {
    const replies = []
    const res = await handleBotMessage({
      update: { message: { chat: { id: 777 }, text: '/start' } },
      bot: 'main',
      telegram: async (_method, body) => { replies.push(body.text) },
      lookupConnectionStatus: async ({ chatId, bot: lookupBot }) => {
        assert.equal(chatId, '777')
        assert.equal(lookupBot, 'main')
        return { connection: { active: false }, error: null }
      },
    })
    assert.equal(res.status, 'start_no_code')
    assert.deepEqual(replies, [buildUserPausedMessage().text])
  })

  it('bare /start on main bot replies with welcome HTML when no row exists', async () => {
    const replies = []
    const res = await handleBotMessage({
      update: { message: { chat: { id: 777 }, text: '/start' } },
      bot: 'main',
      telegram: async (_method, body) => { replies.push(body) },
      lookupConnectionStatus: async ({ chatId, bot: lookupBot }) => {
        assert.equal(chatId, '777')
        assert.equal(lookupBot, 'main')
        return { connection: null, error: null }
      },
    })
    assert.equal(res.status, 'start_no_code')
    assert.equal(replies[0].text, buildUserWelcomeMessage().text)
    assert.equal(replies[0].parse_mode, 'HTML')
  })

  it('bare /start on dev bot prompts to connect without admin data when unconnected or paused', async () => {
    for (const connection of [null, { active: false }]) {
      const replies = []
      const res = await handleBotMessage({
        update: { message: { chat: { id: 777 }, text: '/start' } },
        bot: 'dev',
        telegram: async (_method, body) => { replies.push(body) },
        lookupConnectionStatus: async ({ chatId, bot: lookupBot }) => {
          assert.equal(chatId, '777')
          assert.equal(lookupBot, 'dev')
          return { connection, error: null }
        },
      })
      assert.equal(res.status, 'dev_connect_required')
      assert.equal(replies[0].text, buildAdminConnectPromptMessage().text)
      assert.equal(replies[0].parse_mode, 'HTML')
    }
  })

  it('bare /start on dev bot opens admin console when active = true', async () => {
    const replies = []
    const res = await handleBotMessage({
      update: { message: { chat: { id: 777 }, text: '/start' } },
      bot: 'dev',
      telegram: async (_method, body) => { replies.push(body) },
      lookupConnectionStatus: async ({ chatId, bot: lookupBot }) => {
        assert.equal(chatId, '777')
        assert.equal(lookupBot, 'dev')
        return { connection: { active: true }, displayName: 'AdminUser', error: null }
      },
      handleDevCommandFn: async ({ text, displayName }) => {
        assert.equal(text, '/start')
        assert.equal(displayName, 'AdminUser')
        return { text: 'Admin Console Ready', parseMode: 'HTML' }
      },
    })
    assert.equal(res.status, 'start_no_code')
    assert.equal(replies[0].text, 'Admin Console Ready')
  })

  it('bare /start falls back to welcome text on lookup error and webhook still returns 200', async () => {
    const replies = []
    const outcome = await processWebhookUpdate({
      providedSecret: 'main-sec',
      mainSecret: 'main-sec',
      devSecret: 'dev-sec',
      adminChatId: '999',
      update: { message: { chat: { id: 777 }, text: '/start' } },
      telegram: async (_method, body) => { replies.push(body.text) },
      handleMessage: async (msgUpdate, { bot }) => {
        await handleBotMessage({
          update: msgUpdate,
          bot,
          telegram: async (_method, body) => { replies.push(body.text) },
          lookupConnectionStatus: async () => ({
            connection: null,
            error: { message: 'db timeout' },
          }),
        })
      },
    })
    assert.deepEqual(outcome, { status: 200, body: 'OK' })
    assert.deepEqual(replies, [buildUserWelcomeMessage().text])
  })

  it('/start with a valid code still goes through the existing link flow', async () => {
    const code = 'ABCDEF0123456789ABCDEF0123456789'
    let consumedWith = null
    const replies = []
    const res = await handleBotMessage({
      update: { message: { chat: { id: 777, username: 'gamer' }, text: `/start ${code}` } },
      bot: 'main',
      telegram: async (_method, body) => { replies.push(body) },
      lookupConnectionStatus: async () => {
        throw new Error('should not query connection status when code is present')
      },
      lookupLinkCodeOwner: async () => ({ userId: 'user-1', error: null }),
      isAdminUser: async () => ({ isAdmin: false, error: null }),
      consumeLinkCode: async (args) => {
        consumedWith = args
        return { userId: 'user-1', error: null }
      },
    })
    assert.equal(res.status, 'connected')
    assert.deepEqual(consumedWith, {
      code,
      chatId: '777',
      username: null,
      bot: 'main',
    })
    assert.equal(replies[0].text, buildUserConnectedMessage('there').text)
    assert.equal(replies[0].parse_mode, 'HTML')
  })

  it('bare /start filters by telegram_bot so a chat connected on main does not look connected on dev', async () => {
    const connections = [{ chat_id: '777', telegram_bot: 'main', active: true }]
    const replies = []
    const res = await handleBotMessage({
      update: { message: { chat: { id: 777 }, text: '/start' } },
      bot: 'dev',
      telegram: async (_method, body) => { replies.push(body.text) },
      lookupConnectionStatus: async ({ chatId, bot: lookupBot }) => {
        const match = connections.find(
          (c) => c.chat_id === chatId && c.telegram_bot === lookupBot
        )
        return { connection: match ? { active: match.active } : null, error: null }
      },
    })
    assert.equal(res.status, 'dev_connect_required')
    assert.deepEqual(replies, [buildAdminConnectPromptMessage().text])
  })
})
