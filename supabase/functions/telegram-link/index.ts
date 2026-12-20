// @ts-nocheck
import { createClient } from 'jsr:@supabase/supabase-js@2'
import {
  handleBotMessage,
  processWebhookUpdate,
  resolveBotFromSecret,
} from './callbackHandler.mjs'

const supabaseUrl = Deno.env.get('SUPABASE_URL')
const supabaseServiceKey =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
  Deno.env.get('SUPABASE_SECRET_KEY')
const telegramToken = Deno.env.get('TELEGRAM_BOT_TOKEN')
const telegramDevToken = Deno.env.get('TELEGRAM_DEV_BOT_TOKEN')
const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET')
const devWebhookSecret = Deno.env.get('TELEGRAM_DEV_WEBHOOK_SECRET')
const adminChatId = Deno.env.get('ADMIN_TELEGRAM_CHAT_ID')

const LINK_ATTEMPT_WINDOW_MS = 15 * 60 * 1000
const MAX_LINK_ATTEMPTS = 8
const linkAttempts = new Map<number, { windowStartedAt: number; count: number }>()

function isLinkAttemptRateLimited(chatId: number, now = Date.now()) {
  for (const [id, attempt] of linkAttempts) {
    if (now - attempt.windowStartedAt >= LINK_ATTEMPT_WINDOW_MS) {
      linkAttempts.delete(id)
    }
  }

  const attempt = linkAttempts.get(chatId)
  if (!attempt || now - attempt.windowStartedAt >= LINK_ATTEMPT_WINDOW_MS) {
    linkAttempts.set(chatId, { windowStartedAt: now, count: 1 })
    return false
  }

  attempt.count += 1
  return attempt.count > MAX_LINK_ATTEMPTS
}

function createTelegramClient(bot: 'main' | 'dev') {
  const token = bot === 'dev' ? telegramDevToken : telegramToken
  const envName = bot === 'dev' ? 'TELEGRAM_DEV_BOT_TOKEN' : 'TELEGRAM_BOT_TOKEN'

  return async function telegram(method: string, body: Record<string, unknown>) {
    if (!token) {
      console.warn(`[telegram-link] ${envName} is not configured; skipping reply`)
      return
    }

    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (!response.ok) {
        console.warn(`[telegram-link] Telegram ${method} failed (${response.status})`)
      }
    } catch {
      console.warn(`[telegram-link] Telegram ${method} network error`)
    }
  }
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  const providedSecret = request.headers.get('X-Telegram-Bot-Api-Secret-Token')
  const bot = resolveBotFromSecret(providedSecret, {
    mainSecret: webhookSecret,
    devSecret: devWebhookSecret,
  })
  if (!bot) {
    return new Response('Unauthorized', { status: 401 })
  }

  if (!supabaseUrl || !supabaseServiceKey) {
    return new Response('Supabase server configuration missing', { status: 500 })
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey)

  let update: {
    callback_query?: Record<string, unknown>
    message?: {
      chat?: { id: number; username?: string }
      text?: string
    }
  }

  try {
    update = await request.json()
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  const telegram = createTelegramClient(bot)

  const outcome = await processWebhookUpdate({
    providedSecret,
    mainSecret: webhookSecret,
    devSecret: devWebhookSecret,
    adminChatId,
    update,
    telegram,
    consumeAction: async ({ token, chatId, bot: actionBot }) => {
      const { data, error } = await supabase.rpc('consume_telegram_alert_action', {
        p_token: token,
        p_chat_id: chatId,
        p_telegram_bot: actionBot || 'main',
      })
      if (error || !Array.isArray(data) || data.length === 0) {
        return { status: 'unknown' }
      }
      return data[0]
    },
    handleMessage: async (msgUpdate, { bot: msgBot }) => {
      await handleBotMessage({
        update: msgUpdate,
        bot: msgBot,
        telegram,
        isRateLimited: isLinkAttemptRateLimited,
        lookupConnectionStatus: async ({ chatId, bot: lookupBot }) => {
          const { data, error } = await supabase
            .from('telegram_connections')
            .select('active')
            .eq('chat_id', chatId)
            .eq('telegram_bot', lookupBot)
            .maybeSingle()
          return { connection: data || null, error }
        },
        lookupLinkCodeOwner: async (code) => {
          const { data, error } = await supabase
            .from('telegram_link_codes')
            .select('user_id')
            .eq('code', code)
            .is('used_at', null)
            .gt('expires_at', new Date().toISOString())
            .maybeSingle()
          return { userId: data?.user_id || null, error }
        },
        isAdminUser: async (ownerUserId) => {
          const { data, error } = await supabase
            .from('admin_users')
            .select('user_id')
            .eq('user_id', ownerUserId)
            .maybeSingle()
          return { isAdmin: Boolean(data), error }
        },
        consumeLinkCode: async ({ code, chatId, username, bot: codeBot }) => {
          const { data, error } = await supabase.rpc('consume_telegram_link_code', {
            p_code: code,
            p_chat_id: chatId,
            p_username: username,
            p_telegram_bot: codeBot,
          })
          return { userId: data || null, error }
        },
        deactivateConnection: async ({ chatId, bot: stopBot }) => {
          const { error } = await supabase
            .from('telegram_connections')
            .update({ active: false, inactive_reason: 'User sent /stop' })
            .eq('chat_id', chatId)
            .eq('telegram_bot', stopBot)
          return { error }
        },
      })
    },
  })

  return new Response(outcome.body, { status: outcome.status })
})
