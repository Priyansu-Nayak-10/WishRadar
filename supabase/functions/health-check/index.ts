// @ts-nocheck
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { logError, pruneErrorLog } from '../_shared/errorLog.mjs'
import { runHealthCheck, selectHealthCheckToken } from './healthCheckCore.mjs'

const supabaseUrl = Deno.env.get('SUPABASE_URL')
const supabaseServiceKey =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
  Deno.env.get('SUPABASE_SECRET_KEY')
const telegramDevToken = Deno.env.get('TELEGRAM_DEV_BOT_TOKEN')
const telegramToken = Deno.env.get('TELEGRAM_BOT_TOKEN')
const adminChatId = Deno.env.get('ADMIN_TELEGRAM_CHAT_ID')
const healthCheckSecret = Deno.env.get('HEALTH_CHECK_SECRET')

async function sendTelegramMessage({ chatId, text }: { chatId: string; text: string }) {
  const { token, usedFallback } = selectHealthCheckToken({
    devToken: telegramDevToken,
    mainToken: telegramToken,
  })
  if (!token) {
    return { ok: false, error: 'Neither TELEGRAM_DEV_BOT_TOKEN nor TELEGRAM_BOT_TOKEN is configured' }
  }
  if (usedFallback) {
    console.warn('[health-check] TELEGRAM_DEV_BOT_TOKEN is missing; falling back to TELEGRAM_BOT_TOKEN')
  }
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
    })
    if (!response.ok) {
      await logError({
        supabaseUrl,
        serviceKey: supabaseServiceKey,
        job: 'health-check',
        message: `Telegram sendMessage failed (${response.status})`,
      })
      return { ok: false, status: response.status }
    }
    const data = await response.json().catch(() => ({}))
    return { ok: data?.ok !== false }
  } catch {
    await logError({
      supabaseUrl,
      serviceKey: supabaseServiceKey,
      job: 'health-check',
      message: 'Telegram sendMessage network error',
    })
    return { ok: false }
  }
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  if (!supabaseUrl || !supabaseServiceKey) {
    return new Response('Supabase server configuration missing', { status: 500 })
  }

  const client = createClient(supabaseUrl, supabaseServiceKey)

  const outcome = await runHealthCheck({
    providedSecret: request.headers.get('X-Health-Check-Secret'),
    expectedSecret: healthCheckSecret,
    adminChatId,
    readJobs: async () => {
      const { data, error } = await client
        .from('job_health')
        .select('job_name,last_success_at,failing_since,last_warned_at,updated_at')
        .order('job_name', { ascending: true })
      if (error) throw new Error(`Failed to read job_health: ${error.message}`)
      return data || []
    },
    updateJob: async (jobName: string, patch: Record<string, unknown>) => {
      const { error } = await client
        .from('job_health')
        .update(patch)
        .eq('job_name', jobName)
      if (error) throw new Error(`Failed to update job_health: ${error.message}`)
    },
    sendTelegram: sendTelegramMessage,
  })

  await pruneErrorLog({ supabaseUrl, serviceKey: supabaseServiceKey })

  return new Response(JSON.stringify(outcome.body), {
    status: outcome.status,
    headers: { 'Content-Type': 'application/json' },
  })
})
