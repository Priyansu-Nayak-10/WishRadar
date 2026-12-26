// @ts-nocheck
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { logError } from '../_shared/errorLog.mjs'
import { previewFreeGameAlertQueue } from '../_shared/queuePreview.mjs'
import {
  handleBotMessage,
  processWebhookUpdate,
  resolveBotFromSecret,
} from './callbackHandler.mjs'
import { handleDevCallback, handleDevCommand } from './commands/devCommands.mjs'
import { handleUserCallback, handleUserCommand } from './commands/userCommands.mjs'
import {
  createPerChatThrottle,
  fetchPaginatedRows,
  sendTelegramApiCall,
} from './commands/webhookHelpers.mjs'

const supabaseUrl = Deno.env.get('SUPABASE_URL')
const supabaseServiceKey =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
  Deno.env.get('SUPABASE_SECRET_KEY')
const telegramToken = Deno.env.get('TELEGRAM_BOT_TOKEN')
const telegramDevToken = Deno.env.get('TELEGRAM_DEV_BOT_TOKEN')
const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET')
const devWebhookSecret = Deno.env.get('TELEGRAM_DEV_WEBHOOK_SECRET')
const adminChatId = Deno.env.get('ADMIN_TELEGRAM_CHAT_ID')
const itadApiKey = Deno.env.get('ITAD_API_KEY')

const LINK_ATTEMPT_WINDOW_MS = 15 * 60 * 1000
const MAX_LINK_ATTEMPTS = 8
const linkAttempts = new Map<number, { windowStartedAt: number; count: number }>()

const CMD_WINDOW_MS = 60 * 1000
const MAX_CMDS_PER_MIN = 20
const cmdAttempts = new Map<number, { windowStartedAt: number; count: number; warned: boolean }>()
const unauthorizedDevLogThrottle = createPerChatThrottle({ windowMs: 60 * 1000 })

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

function checkCommandRateLimit(chatId: number, now = Date.now()) {
  for (const [id, entry] of cmdAttempts) {
    if (now - entry.windowStartedAt >= CMD_WINDOW_MS) {
      cmdAttempts.delete(id)
    }
  }
  const entry = cmdAttempts.get(chatId)
  if (!entry || now - entry.windowStartedAt >= CMD_WINDOW_MS) {
    cmdAttempts.set(chatId, { windowStartedAt: now, count: 1, warned: false })
    return { limited: false, shouldWarn: false }
  }
  entry.count += 1
  if (entry.count <= MAX_CMDS_PER_MIN) {
    return { limited: false, shouldWarn: false }
  }
  const shouldWarn = !entry.warned
  entry.warned = true
  return { limited: true, shouldWarn }
}

let cachedDealsSnapshot: { loadedAt: number; deals: any[] } = { loadedAt: 0, deals: [] }

async function loadDealsSnapshot() {
  if (Date.now() - cachedDealsSnapshot.loadedAt < 5 * 60 * 1000 && cachedDealsSnapshot.deals.length > 0) {
    return cachedDealsSnapshot.deals
  }
  try {
    const res = await fetch('https://wishradar.vercel.app/data/itad-deals.json', {
      signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) return cachedDealsSnapshot.deals
    const data = await res.json()
    const deals = Array.isArray(data?.deals) ? data.deals : Array.isArray(data) ? data : []
    cachedDealsSnapshot = { loadedAt: Date.now(), deals }
    return deals
  } catch {
    return cachedDealsSnapshot.deals
  }
}

async function searchItadFallback(query: string) {
  if (!itadApiKey || !itadApiKey.trim()) return []
  try {
    const searchUrl = new URL('https://api.isthereanydeal.com/games/search/v1')
    searchUrl.searchParams.set('title', query)
    searchUrl.searchParams.set('results', '5')
    const res = await fetch(searchUrl.toString(), {
      headers: { 'ITAD-API-Key': itadApiKey.trim(), Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) return []
    const items = await res.json()
    return Array.isArray(items)
      ? items.slice(0, 5).map((item) => ({ itadId: item.id, title: item.title }))
      : []
  } catch {
    return []
  }
}

function createTelegramClient(bot: 'main' | 'dev') {
  const token = bot === 'dev' ? telegramDevToken : telegramToken
  const envName = bot === 'dev' ? 'TELEGRAM_DEV_BOT_TOKEN' : 'TELEGRAM_BOT_TOKEN'

  return async function telegram(method: string, body: Record<string, unknown>) {
    if (!token) {
      console.warn(`[telegram-link] ${envName} is not configured; skipping reply`)
      return
    }
    await sendTelegramApiCall({
      token,
      method,
      body,
      bot,
      logErrorFn: (message: string) =>
        logError({ supabaseUrl, serviceKey: supabaseServiceKey, job: 'telegram-link', message }),
    })
  }
}

function buildUserStore(supabase: any) {
  return {
    getConnectionByChat: async (chatId: unknown, bot: string) => {
      const { data } = await supabase
        .from('telegram_connections')
        .select('user_id, active, telegram_bot')
        .eq('chat_id', String(chatId))
        .eq('telegram_bot', bot)
        .maybeSingle()
      return data || null
    },
    getUserEmail: async (userId: string) => {
      try {
        const { data } = await supabase.auth.admin.getUserById(userId)
        return data?.user?.email || null
      } catch {
        return null
      }
    },
    getSettings: async (userId: string) => {
      const { data } = await supabase
        .from('notification_settings')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle()
      return data || {}
    },
    upsertSettings: async (userId: string, patch: Record<string, unknown>) => {
      const { data } = await supabase
        .from('notification_settings')
        .upsert(
          { user_id: userId, ...patch, updated_at: new Date().toISOString() },
          { onConflict: 'user_id' }
        )
        .select('*')
        .single()
      return data || patch
    },
    getActiveFreeGames: async (now: Date) => {
      const { data } = await supabase
        .from('free_game_windows')
        .select('game_key, title, platform, source, end_at')
        .gt('end_at', now.toISOString())
        .order('end_at', { ascending: true })
        .limit(50)
      return data || []
    },
    getTopDeals: async () => {
      const deals = await loadDealsSnapshot()
      return deals.slice(0, 50)
    },
    getSavedGames: async (userId: string, listType: string) => {
      const { data } = await supabase
        .from('saved_games')
        .select('title, platform')
        .eq('user_id', userId)
        .eq('list_type', listType)
        .order('created_at', { ascending: false })
        .limit(100)
      return data || []
    },
    searchGames: async (query: string) => {
      const q = query.trim().toLowerCase()
      const deals = await loadDealsSnapshot()
      const cached = deals
        .filter((d) => String(d?.title || '').toLowerCase().includes(q))
        .slice(0, 5)
      if (cached.length > 0) return cached
      return searchItadFallback(query)
    },
    findGameById: async (id: string) => {
      const deals = await loadDealsSnapshot()
      const hit = deals.find((d) => String(d?.itadId || d?.id) === id)
      if (hit) return hit
      if (!itadApiKey || !itadApiKey.trim()) return null
      try {
        const res = await fetch(
          `https://api.isthereanydeal.com/games/info/v2?id=${encodeURIComponent(id)}`,
          {
            headers: { 'ITAD-API-Key': itadApiKey.trim(), Accept: 'application/json' },
            signal: AbortSignal.timeout(4000),
          }
        )
        if (!res.ok) return null
        const info = await res.json()
        return info?.title ? { itadId: id, title: info.title, image: info?.assets?.banner600 || null } : null
      } catch {
        return null
      }
    },
    addToWishlist: async (userId: string, game: any) => {
      const titleKey = String(game.title || '').trim().toLowerCase()
      if (titleKey) {
        const { data: ownedRow } = await supabase
          .from('saved_games')
          .select('id')
          .eq('user_id', userId)
          .eq('list_type', 'library')
          .eq('title_key', titleKey)
          .maybeSingle()
        if (ownedRow) {
          return { alreadyInLibrary: true }
        }
      }
      await supabase.from('saved_games').upsert(
        {
          user_id: userId,
          list_type: 'wishlist',
          title: game.title,
          platform: Array.isArray(game.platforms) ? game.platforms.join(', ') : (game.platform || 'PC'),
          image: game.image || null,
          source: 'telegram_search',
          source_id: String(game.itadId || game.id || ''),
        },
        { onConflict: 'user_id,list_type,title_key', ignoreDuplicates: true }
      )
      return { alreadyInLibrary: false }
    },
    lookupAlertAction: async (token: string) => {
      const { data } = await supabase
        .from('telegram_alert_actions')
        .select('user_id, game_key, title, expires_at')
        .eq('token', token)
        .gt('expires_at', new Date().toISOString())
        .maybeSingle()
      return data || null
    },
    upsertSnooze: async ({ userId, gameKey, snoozedUntil }) => {
      await supabase.from('alert_snoozes').upsert(
        { user_id: userId, game_key: gameKey, snoozed_until: snoozedUntil },
        { onConflict: 'user_id,game_key' }
      )
    },
  }
}

function buildDevStore(supabase: any) {
  return {
    hasMainSecret: Boolean(webhookSecret),
    hasDevSecret: Boolean(devWebhookSecret),
    getAdminAlertSettings: async (chatId: unknown) => {
      if (chatId == null) return null
      const { data: conn } = await supabase
        .from('telegram_connections')
        .select('user_id')
        .eq('chat_id', String(chatId))
        .eq('telegram_bot', 'dev')
        .maybeSingle()
      if (!conn?.user_id) return null
      const { data } = await supabase
        .from('notification_settings')
        .select('enabled, mode, digest_mode')
        .eq('user_id', conn.user_id)
        .maybeSingle()
      return data || { enabled: false, mode: 'all', digest_mode: 'off' }
    },
    updateAdminAlertSettings: async (chatId: unknown, patch: Record<string, unknown>) => {
      if (chatId == null) return null
      const { data: conn } = await supabase
        .from('telegram_connections')
        .select('user_id')
        .eq('chat_id', String(chatId))
        .eq('telegram_bot', 'dev')
        .maybeSingle()
      if (!conn?.user_id) return null
      const { data } = await supabase
        .from('notification_settings')
        .upsert(
          { user_id: conn.user_id, ...patch, updated_at: new Date().toISOString() },
          { onConflict: 'user_id' }
        )
        .select('enabled, mode, digest_mode')
        .single()
      return data || null
    },
    getDeliveryHealth: async (now: Date) => {
      const since24h = new Date(now.getTime() - 24 * 3600 * 1000).toISOString()
      const [sent24Res, latestRes] = await Promise.all([
        supabase.from('sent_alerts').select('id', { count: 'exact', head: true }).gte('sent_at', since24h),
        supabase.from('sent_alerts').select('sent_at').order('sent_at', { ascending: false }).limit(1),
      ])
      return {
        sent24h: sent24Res.count || 0,
        lastSentAt: latestRes.data?.[0]?.sent_at || null,
      }
    },
    getJobHealth: async () => {
      const { data } = await supabase
        .from('job_health')
        .select('job_name, last_success_at, failing_since, last_warned_at')
        .order('job_name', { ascending: true })
      return data || []
    },
    getErrorCount24h: async (now: Date) => {
      const since = new Date(now.getTime() - 24 * 3600 * 1000).toISOString()
      const { count } = await supabase
        .from('error_log')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', since)
      return count || 0
    },
    getRecentErrors: async (limit = 10) => {
      const { data } = await supabase
        .from('error_log')
        .select('job, message, created_at')
        .order('created_at', { ascending: false })
        .limit(limit)
      return data || []
    },
    getStats: async (now: Date) => {
      const since24h = new Date(now.getTime() - 24 * 3600 * 1000).toISOString()
      const since7d = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString()
      const [
        profilesRes,
        totalConnRes,
        activeMainRes,
        activeDevRes,
        sent24Res,
        sent7dRes,
        dayBeforeRes,
        midWindowRes,
        endingSoonRes,
      ] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('telegram_connections').select('id', { count: 'exact', head: true }),
        supabase.from('telegram_connections').select('id', { count: 'exact', head: true }).eq('telegram_bot', 'main').eq('active', true),
        supabase.from('telegram_connections').select('id', { count: 'exact', head: true }).eq('telegram_bot', 'dev').eq('active', true),
        supabase.from('sent_alerts').select('id', { count: 'exact', head: true }).gte('sent_at', since24h),
        supabase.from('sent_alerts').select('id', { count: 'exact', head: true }).gte('sent_at', since7d),
        supabase.from('sent_alerts').select('id', { count: 'exact', head: true }).gte('sent_at', since7d).eq('alert_kind', 'day_before'),
        supabase.from('sent_alerts').select('id', { count: 'exact', head: true }).gte('sent_at', since7d).eq('alert_kind', 'mid_window'),
        supabase.from('sent_alerts').select('id', { count: 'exact', head: true }).gte('sent_at', since7d).eq('alert_kind', 'ending_soon'),
      ])
      const byKind: Record<string, number> = {}
      if (dayBeforeRes.count) byKind.day_before = dayBeforeRes.count
      if (midWindowRes.count) byKind.mid_window = midWindowRes.count
      if (endingSoonRes.count) byKind.ending_soon = endingSoonRes.count
      return {
        users: profilesRes.count || 0,
        totalConnections: totalConnRes.count || 0,
        activeMain: activeMainRes.count || 0,
        activeDev: activeDevRes.count || 0,
        sent24h: sent24Res.count || 0,
        sent7d: sent7dRes.count || 0,
        byKind,
      }
    },
    previewQueue: async (now: Date) => {
      const readAll = (buildQuery: () => any) =>
        fetchPaginatedRows({
          pageSize: 1000,
          maxPages: 10,
          fetchRange: async (from: number, to: number) => {
            const { data } = await buildQuery().range(from, to)
            return data || []
          },
        })
      const [winRes, connRes, setRes, libRes, wishRes, sentRes, disRes, snzRes] = await Promise.all([
        readAll(() => supabase.from('free_game_windows').select('game_key, title, normalized_title, platform, start_at, end_at, skip_first_alert').order('game_key', { ascending: true })),
        readAll(() => supabase.from('telegram_connections').select('user_id, active').eq('active', true).order('id', { ascending: true })),
        readAll(() => supabase.from('notification_settings').select('user_id, enabled, mode, platforms, ending_hours, timezone, quiet_enabled, quiet_start, quiet_end').order('user_id', { ascending: true })),
        readAll(() => supabase.from('saved_games').select('user_id, title, normalized_title').eq('list_type', 'library').order('id', { ascending: true })),
        readAll(() => supabase.from('saved_games').select('user_id, title, normalized_title').eq('list_type', 'wishlist').order('id', { ascending: true })),
        readAll(() => supabase.from('sent_alerts').select('user_id, game_key, window_start, alert_kind').order('id', { ascending: true })),
        readAll(() => supabase.from('dismissed_free_alerts').select('user_id, game_key, window_start').order('id', { ascending: true })),
        readAll(() => supabase.from('alert_snoozes').select('user_id, game_key, snoozed_until').order('id', { ascending: true })),
      ])
      const preview = previewFreeGameAlertQueue({
        windows: winRes.rows,
        connections: connRes.rows,
        settings: setRes.rows,
        library: libRes.rows,
        wishlist: wishRes.rows,
        sentAlerts: sentRes.rows,
        dismissedRows: disRes.rows,
        snoozes: snzRes.rows,
        now,
      })
      return {
        ...preview,
        partial: [winRes, connRes, setRes, libRes, wishRes, sentRes, disRes, snzRes].some((r) => r.partial),
      }
    },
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
  const userStore = buildUserStore(supabase)
  const devStore = buildDevStore(supabase)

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
    handleUserCallbackFn: ({ data, chatId }) =>
      handleUserCallback({ data, chatId, store: userStore }),
    handleDevCallbackFn: ({ text, data, chatId }) =>
      data
        ? handleDevCallback({ data, chatId, store: devStore })
        : handleDevCommand({ text, chatId, store: devStore }),
    onUnauthorizedDevAttempt: ({ update: badUpdate }: { update: any }) => {
      const chatKey =
        badUpdate?.message?.chat?.id ??
        badUpdate?.message?.from?.id ??
        badUpdate?.callback_query?.message?.chat?.id ??
        badUpdate?.callback_query?.from?.id ??
        'unknown'
      if (!unauthorizedDevLogThrottle.shouldLog(chatKey)) return
      return logError({
        supabaseUrl,
        serviceKey: supabaseServiceKey,
        job: 'telegram-link',
        message: 'Unauthorized dev-bot update ignored',
      })
    },
    handleMessage: async (msgUpdate, { bot: msgBot }) => {
      await handleBotMessage({
        update: msgUpdate,
        bot: msgBot,
        telegram,
        isRateLimited: isLinkAttemptRateLimited,
        isCommandRateLimited: (cid) => {
          const { limited, shouldWarn } = checkCommandRateLimit(cid)
          if (limited && shouldWarn) {
            telegram('sendMessage', {
              chat_id: cid,
              text: 'Slow down — please wait a minute before sending more commands.',
            })
          }
          return limited
        },
        lookupConnectionStatus: async ({ chatId, bot: lookupBot }) => {
          const { data, error } = await supabase
            .from('telegram_connections')
            .select('user_id, active')
            .eq('chat_id', chatId)
            .eq('telegram_bot', lookupBot)
            .maybeSingle()
          let displayName = null
          if (!error && data?.user_id) {
            const { data: prof } = await supabase
              .from('profiles')
              .select('display_name')
              .eq('id', data.user_id)
              .maybeSingle()
            displayName = prof?.display_name || null
          }
          return { connection: data || null, displayName, error }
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
        consumeLinkCode: async ({ code, chatId, bot: codeBot }) => {
          const { data, error } = await supabase.rpc('consume_telegram_link_code', {
            p_code: code,
            p_chat_id: chatId,
            p_username: null,
            p_telegram_bot: codeBot,
          })
          let displayName = null
          if (!error && data) {
            const { data: prof } = await supabase
              .from('profiles')
              .select('display_name')
              .eq('id', data)
              .maybeSingle()
            displayName = prof?.display_name || null
          }
          return { userId: data || null, displayName, error }
        },
        deactivateConnection: async ({ chatId, bot: stopBot }) => {
          const { error } = await supabase
            .from('telegram_connections')
            .update({ active: false, inactive_reason: 'User sent /stop' })
            .eq('chat_id', chatId)
            .eq('telegram_bot', stopBot)
          return { error }
        },
        handleUserCommandFn: ({ text, chatId }) =>
          handleUserCommand({ text, chatId, store: userStore }),
        handleDevCommandFn: ({ text, chatId, displayName }) =>
          handleDevCommand({ text, chatId, displayName, store: devStore }),
      })
    },
  })

  return new Response(outcome.body, { status: outcome.status })
})
