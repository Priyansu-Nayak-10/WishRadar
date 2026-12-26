import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  handleBotMessage,
  processWebhookUpdate,
} from '../../../supabase/functions/telegram-link/callbackHandler.mjs'
import {
  buildAdminConnectedMessage,
  buildAdminConnectPromptMessage,
  buildUserConnectedMessage,
  buildUserWelcomeBackMessage,
} from '../../../supabase/functions/telegram-link/commands/messages.mjs'
import {
  handleDevCallback,
  handleDevCommand,
} from '../../../supabase/functions/telegram-link/commands/devCommands.mjs'
import { buildSetMyCommandsPayloads } from '../../../scripts/setTelegramCommands.mjs'

describe('Telegram privacy, greetings, and admin console', () => {
  it('user first-connect welcome includes required copy, Menu button, /help, and website username fallback', () => {
    const named = buildUserConnectedMessage('PixelHunter')
    assert.ok(named.text.includes('✅ <b>Account connected!</b>'))
    assert.ok(named.text.includes('Hi PixelHunter,'))
    assert.ok(named.text.includes('free games'))
    assert.ok(named.text.includes('deals'))
    assert.ok(named.text.includes('wishlist price drops'))
    assert.ok(named.text.includes('Menu'))
    assert.ok(named.text.includes('/help'))

    const fallback = buildUserConnectedMessage('')
    assert.ok(fallback.text.includes('Hi there,'))
  })

  it('admin welcome describes alert testing, health checks, jobs, logs, alert status, Menu, and /help', () => {
    const msg = buildAdminConnectedMessage({
      name: 'Priyansu',
      statusLine: '🟢 all jobs healthy (5m ago)',
      alertsStatus: 'OFF (system warnings ON)',
    })
    assert.ok(msg.text.includes('Admin Console Connected!'))
    assert.ok(msg.text.includes('Hi Priyansu,'))
    assert.ok(msg.text.includes('Alert testing'))
    assert.ok(msg.text.includes('Health checks'))
    assert.ok(msg.text.includes('jobs'))
    assert.ok(msg.text.includes('Logs'))
    assert.ok(msg.text.includes('OFF (system warnings ON)'))
    assert.ok(msg.text.includes('Menu'))
    assert.ok(msg.text.includes('/help'))
    assert.equal(msg.text.includes('wishlist price drops'), false)
  })

  it('never uses Telegram first_name or handle; reflects website username changes on next /start', async () => {
    const sent = []
    const consumedPayloads = []
    let currentWebsiteName = 'OldName'

    const telegram = async (_method, payload) => {
      sent.push(payload)
    }

    await handleBotMessage({
      update: {
        message: {
          chat: { id: 1001, first_name: 'TgSecretFirst', username: 'tg_secret_handle' },
          text: '/start AABBCCDDEEFF00112233445566778899',
        },
      },
      bot: 'main',
      telegram,
      lookupLinkCodeOwner: async () => ({ userId: 'u-1', error: null }),
      isAdminUser: async () => ({ isAdmin: false, error: null }),
      consumeLinkCode: async (args) => {
        consumedPayloads.push(args)
        return { userId: 'u-1', displayName: currentWebsiteName, error: null }
      },
    })

    assert.equal(consumedPayloads[0].username, null)
    assert.ok(sent[0].text.includes('Hi OldName,'))
    assert.equal(sent[0].text.includes('TgSecretFirst'), false)
    assert.equal(sent[0].text.includes('tg_secret_handle'), false)

    // Simulate user changing their website username; next bare /start shows new name
    currentWebsiteName = 'NewWebsiteName'
    await handleBotMessage({
      update: {
        message: {
          chat: { id: 1001, first_name: 'TgSecretFirst', username: 'tg_secret_handle' },
          text: '/start',
        },
      },
      bot: 'main',
      telegram,
      lookupConnectionStatus: async () => ({
        connection: { active: true },
        displayName: currentWebsiteName,
        error: null,
      }),
    })

    assert.ok(sent[1].text.includes('Welcome back, NewWebsiteName!'))
    assert.equal(sent[1].text.includes('TgSecretFirst'), false)
    assert.equal(sent[1].text.includes('tg_secret_handle'), false)

    // Fallback to "there" when website username is empty
    const fallbackWelcome = buildUserWelcomeBackMessage('')
    assert.ok(fallbackWelcome.text.includes('Welcome back, there!'))
  })

  it('unconnected admin on dev bot gets Connect your account with no admin data; unauthorized chat gets nothing', async () => {
    const sent = []
    let jobHealthCalled = false
    const telegram = async (_method, payload) => {
      sent.push(payload)
    }

    const resPrompt = await handleBotMessage({
      update: { message: { chat: { id: 999 }, text: '/start' } },
      bot: 'dev',
      telegram,
      lookupConnectionStatus: async () => ({ connection: null, displayName: null, error: null }),
      handleDevCommandFn: async () => {
        jobHealthCalled = true
        return { text: 'SECRET_JOB_DATA' }
      },
    })

    assert.equal(resPrompt.status, 'dev_connect_required')
    assert.equal(jobHealthCalled, false)
    assert.equal(sent[0].text, buildAdminConnectPromptMessage().text)
    assert.equal(sent[0].text.includes('SECRET_JOB_DATA'), false)

    // Unauthorized user on dev bot gets no reply and no admin data
    sent.length = 0
    const outcome = await processWebhookUpdate({
      providedSecret: 'dev-sec',
      mainSecret: 'main-sec',
      devSecret: 'dev-sec',
      adminChatId: '999',
      update: { message: { chat: { id: 777 }, text: '/start' } },
      telegram,
      handleMessage: async () => {
        throw new Error('Should never reach handleMessage for unauthorized dev chat')
      },
    })
    assert.equal(outcome.status, 200)
    assert.equal(sent.length, 0)
  })

  it('admin /alerts toggle, /delivery check, and /testfree work while alerts are OFF', async () => {
    let settings = { enabled: false, mode: 'all', digest_mode: 'off' }
    const store = {
      hasMainSecret: true,
      hasDevSecret: true,
      getAdminAlertSettings: async () => settings,
      updateAdminAlertSettings: async (_chatId, patch) => {
        settings = { ...settings, ...patch }
        return settings
      },
      getJobHealth: async () => [
        { job_name: 'telegram-alerts', last_success_at: '2026-12-26T09:30:00.000Z', failing_since: null },
      ],
      getErrorCount24h: async () => 0,
      getDeliveryHealth: async () => ({ sent24h: 12, lastSentAt: '2026-12-26T09:35:00.000Z' }),
    }

    const now = new Date('2026-12-26T10:00:00.000Z')
    const testFreeReply = await handleDevCommand({ text: '/testfree', chatId: 999, store, now })
    assert.ok(testFreeReply.text.includes('[TEST] FREE NOW'))

    const alertsReply = await handleDevCommand({ text: '/alerts', chatId: 999, store, now })
    assert.ok(alertsReply.text.includes('Status: OFF'))

    const toggled = await handleDevCallback({ data: 'da:en', chatId: 999, store })
    assert.equal(settings.enabled, true)
    assert.ok(toggled.edit.text.includes('Status: ON'))

    const deliveryReply = await handleDevCommand({ text: '/delivery', chatId: 999, store, now })
    assert.ok(deliveryReply.text.includes('On-Time Delivery Check'))
    assert.ok(deliveryReply.text.includes('ON TIME'))
  })

  it('registers user commands on main bot and scopes admin commands only to adminChatId on dev bot', () => {
    const payloads = buildSetMyCommandsPayloads({ adminChatId: '123456' })
    assert.ok(payloads.main.commands.some((c) => c.command === 'deals'))
    assert.equal(payloads.main.commands.some((c) => c.command === 'logs'), false)
    assert.deepEqual(payloads.devClearDefault.commands, [])
    assert.deepEqual(payloads.dev.scope, { type: 'chat', chat_id: '123456' })
    assert.ok(payloads.dev.commands.some((c) => c.command === 'alerts'))
    assert.ok(payloads.dev.commands.some((c) => c.command === 'delivery'))
  })
})
