// @ts-nocheck
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { processWebhookUpdate, resolveBotFromSecret } from './callbackHandler.mjs'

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
    if (!token) throw new Error(`${envName} is not configured`)

    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      throw new Error(`Telegram ${method} failed (${response.status})`)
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
      const chat = msgUpdate.message?.chat
      const text = msgUpdate.message?.text?.trim() || ''
      const startMatch = text.match(/^\/start(?:@[\w]+)?(?:\s+(.+))?$/i)

      if (!chat?.id) return
      if (isLinkAttemptRateLimited(chat.id)) return

      if (!startMatch || !startMatch[1]) {
        await telegram('sendMessage', {
          chat_id: chat.id,
          text: 'Open WishRadar, choose Account, and select Connect Telegram to get a one-time link.',
        })
        return
      }

      const code = startMatch[1].trim().toUpperCase()
      if (!/^[A-F0-9]{32}$/.test(code)) {
        await telegram('sendMessage', {
          chat_id: chat.id,
          text: 'This WishRadar link is invalid or expired. Create a new one in your Account page.',
        })
        return
      }

      if (msgBot === 'dev') {
        const { data: linkRow, error: linkLookupError } = await supabase
          .from('telegram_link_codes')
          .select('user_id')
          .eq('code', code)
          .is('used_at', null)
          .gt('expires_at', new Date().toISOString())
          .maybeSingle()

        if (linkLookupError) {
          await telegram('sendMessage', {
            chat_id: chat.id,
            text: 'WishRadar could not verify this link. Please try again.',
          })
          return
        }

        if (linkRow?.user_id) {
          const { data: adminRow, error: adminError } = await supabase
            .from('admin_users')
            .select('user_id')
            .eq('user_id', linkRow.user_id)
            .maybeSingle()

          if (adminError || !adminRow) {
            await telegram('sendMessage', {
              chat_id: chat.id,
              text: 'This bot is for testing only.',
            })
            return
          }
        }
      }

      const { data: userId, error: linkError } = await supabase.rpc('consume_telegram_link_code', {
        p_code: code,
        p_chat_id: String(chat.id),
        p_username: chat.username || null,
        p_telegram_bot: msgBot,
      })

      if (linkError) {
        await telegram('sendMessage', {
          chat_id: chat.id,
          text: 'WishRadar could not verify this link. Please try again.',
        })
        return
      }

      if (!userId) {
        await telegram('sendMessage', {
          chat_id: chat.id,
          text: 'This WishRadar link is invalid or expired. Create a new one in your Account page.',
        })
        return
      }

      await telegram('sendMessage', {
        chat_id: chat.id,
        text: 'Telegram connected successfully to WishRadar. Free-game alerts are ready to be configured.',
      })
    },
  })

  return new Response(outcome.body, { status: outcome.status })
})
