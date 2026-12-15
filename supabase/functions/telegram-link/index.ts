// @ts-nocheck
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { processWebhookUpdate, verifyWebhookSecret } from './callbackHandler.mjs'

const supabaseUrl = Deno.env.get('SUPABASE_URL')
const supabaseServiceKey =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
  Deno.env.get('SUPABASE_SECRET_KEY')
const telegramToken = Deno.env.get('TELEGRAM_BOT_TOKEN')
const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET')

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

async function telegram(method: string, body: Record<string, unknown>) {
  if (!telegramToken) throw new Error('TELEGRAM_BOT_TOKEN is not configured')

  const response = await fetch(`https://api.telegram.org/bot${telegramToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    throw new Error(`Telegram ${method} failed (${response.status})`)
  }
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  if (!verifyWebhookSecret(request.headers.get('X-Telegram-Bot-Api-Secret-Token'), webhookSecret)) {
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

  const outcome = await processWebhookUpdate({
    providedSecret: request.headers.get('X-Telegram-Bot-Api-Secret-Token'),
    expectedSecret: webhookSecret,
    update,
    telegram,
    consumeAction: async ({ token, chatId }) => {
      const { data, error } = await supabase.rpc('consume_telegram_alert_action', {
        p_token: token,
        p_chat_id: chatId,
      })
      if (error || !Array.isArray(data) || data.length === 0) {
        return { status: 'unknown' }
      }
      return data[0]
    },
    handleMessage: async (msgUpdate) => {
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

      const { data: userId, error: linkError } = await supabase.rpc('consume_telegram_link_code', {
        p_code: code,
        p_chat_id: String(chat.id),
        p_username: chat.username || null,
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
