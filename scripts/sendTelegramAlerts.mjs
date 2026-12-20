import { pathToFileURL } from 'node:url'
import { logError, pruneErrorLog } from '../supabase/functions/_shared/errorLog.mjs'
import { isInQuietHours, isSnoozed } from '../supabase/functions/_shared/telegramPrefs.mjs'
import {
  shouldSendWishlistAlert,
  isConsoleGame,
  isAlertDue,
} from '../src/lib/wishlistAlerts.js'
import {
  bestDeal,
  createItadClient,
  fetchPrices,
  resolveItadId,
  shouldAlert,
} from './lib/itad.mjs'
import {
  buildDismissedFreeAlertKeySet,
  buildSentAlertKeySet,
  buildAlertMessage,
  buildFreeGameAlertCandidates,
  buildWindowsFromSnapshots,
  computeActionTokenExpiry,
  createRateLimiter,
  filterConnectionsForMode,
  generateActionToken,
  hasAlreadySentAlert,
  isExpiredDeal,
  isFreeAlertDismissed,
  isOwnedTitle,
  normalizeOwnedTitle,
  normalizeTitle,
  resolveFreeGameWindowsWithFirstSeen,
  resolveWindowStart,
  selectBotTokenForUser,
  sendPhotoOrText,
  sendWithRetries,
  shouldSendFreeGameForUser,
  shouldSendWishlistDealForUser,
} from './lib/telegramAlertHelpers.mjs'

function getConfig() {
  return {
    DRY_RUN: process.env.DRY_RUN === '1' || process.argv.includes('--dry-run'),
    DEV_ONLY: process.argv.includes('--dev-only'),
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_KEY:
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_SECRET_KEY,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_DEV_BOT_TOKEN: process.env.TELEGRAM_DEV_BOT_TOKEN,
    ITAD_API_KEY: process.env.ITAD_API_KEY,
  }
}

const RESOLVED_TTL_MS = 30 * 24 * 60 * 60 * 1000
const UNRESOLVED_TTL_MS = 7 * 24 * 60 * 60 * 1000

const SAMPLE_DRY_RUN_TITLES = [
  'Elden Ring',
  'Cyberpunk 2077',
  'Hades II',
  "Baldur's Gate 3",
  'Hollow Knight',
]

function requireEnv(name, value) {
  if (!value) throw new Error(`Missing required server environment variable: ${name}`)
}

function formatInr(amount) {
  const val = Number(amount)
  if (!Number.isFinite(val)) return '₹0'
  if (val === 0) return 'Free'
  const hasPaise = Math.abs(val - Math.trunc(val)) > 0.001
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  }).format(val)
}

async function supabase(method, path, body, prefer) {
  const { SUPABASE_URL, SUPABASE_KEY } = getConfig()
  if (!SUPABASE_URL || !SUPABASE_KEY) return null
  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (prefer) headers.Prefer = prefer

  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) {
    const detail = await response.text()
    throw new Error(`Supabase ${method} ${path} failed (${response.status}): ${detail}`)
  }
  if (response.status === 204) return null
  const text = await response.text()
  if (!text.trim()) return null
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`Supabase ${method} ${path} returned invalid JSON`)
  }
}

const SUPABASE_PAGE_SIZE = 1000

export async function supabaseSelectAll(path, { orderBy, pageSize = SUPABASE_PAGE_SIZE, fetchPage } = {}) {
  const loader = fetchPage || ((pagePath) => supabase('GET', pagePath))
  const allRows = []
  let offset = 0
  const sep = path.includes('?') ? '&' : '?'
  const orderParam = orderBy ? `order=${encodeURIComponent(orderBy)}.asc&` : ''

  while (true) {
    const pagePath = `${path}${sep}${orderParam}limit=${pageSize}&offset=${offset}`
    const rows = await loader(pagePath)
    if (!Array.isArray(rows)) {
      return rows
    }
    allRows.push(...rows)
    if (rows.length < pageSize) {
      break
    }
    offset += pageSize
  }

  return allRows
}

async function loadJson(path) {
  const fs = await import('node:fs/promises')
  return JSON.parse(await fs.readFile(path, 'utf8'))
}

async function rawTelegramPost(chatId, payload, rateLimiter, botToken) {
  if (!botToken) {
    throw new Error('Missing bot token for Telegram delivery')
  }
  const activeToken = botToken
  const post = async (method, body) => {
    if (rateLimiter) await rateLimiter.wait(chatId)
    const response = await fetch(
      `https://api.telegram.org/bot${activeToken}/${method}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      }
    )
    let data = null
    try {
      data = await response.json()
    } catch {
      data = {}
    }
    if (response.status === 429) {
      const headerRetry = response.headers?.get?.('Retry-After')
      const retryAfter = Number(data?.parameters?.retry_after ?? headerRetry ?? 2)
      return {
        status: 429,
        ok: false,
        retryAfter: Number.isFinite(retryAfter) && retryAfter >= 0 ? retryAfter : 2,
      }
    }
    return {
      status: response.status,
      ok: response.ok && data?.ok !== false,
      description: typeof data?.description === 'string' ? data.description.slice(0, 200) : '',
    }
  }

  return sendPhotoOrText({
    sendFn: (targetChatId, method, body) =>
      post(method, {
        chat_id: targetChatId,
        disable_web_page_preview: true,
        ...body,
      }),
    chatId,
    payload,
  })
}

async function markConnectionInactive(chatId, status, telegramBot = 'main', detail = '') {
  const { DRY_RUN } = getConfig()
  if (DRY_RUN) return
  const reason = detail
    ? `Telegram ${status}: ${String(detail).slice(0, 120)}`
    : `Telegram ${status}: connection rejected`
  await supabase(
    'PATCH',
    `telegram_connections?chat_id=eq.${encodeURIComponent(chatId)}&telegram_bot=eq.${encodeURIComponent(telegramBot)}`,
    { active: false, inactive_reason: reason },
    'return=minimal'
  )
}

async function deliverTelegramMessage({
  chatId,
  kind,
  payload,
  dryRunLog,
  stats,
  rateLimiter,
  botToken,
  telegramBot = 'main',
}) {
  const { DRY_RUN } = getConfig()
  if (DRY_RUN) {
    console.log(
      `[DRY_RUN] kind=${kind} photo=${Boolean(payload.photo)} buttons=${payload.replyMarkup?.inline_keyboard?.[0]?.length || 0}`
    )
    dryRunLog.push({
      kind,
      photo: Boolean(payload.photo),
      buttons: payload.replyMarkup?.inline_keyboard?.[0]?.length || 0,
    })
    return { ok: true }
  }

  try {
    const res = await sendWithRetries({
      sendFn: (targetChatId, targetPayload) =>
        rawTelegramPost(targetChatId, targetPayload, rateLimiter, botToken),
      chatId,
      payload,
      on403: (blockedChatId) => markConnectionInactive(blockedChatId, 403, telegramBot),
      on400: (blockedChatId, desc) => markConnectionInactive(blockedChatId, 400, telegramBot, desc),
    })
    if (res.retried) stats.retried++
    if (res.givenUp) {
      stats.givenUp++
      console.warn(
        `[WARN] Gave up sending alert kind=${kind}: ${res.reason || `status=${res.status}`}`
      )
    }
    return res
  } catch (err) {
    if (telegramBot === 'dev') {
      console.warn(`[WARN] Dev-bot delivery error kind=${kind}: ${err?.message || err}`)
      return { ok: false, reason: err?.message || 'Dev delivery error' }
    }
    throw err
  }
}

async function logSenderError(message) {
  const { DRY_RUN, SUPABASE_URL, SUPABASE_KEY } = getConfig()
  if (DRY_RUN || !SUPABASE_URL || !SUPABASE_KEY) return
  await logError({
    supabaseUrl: SUPABASE_URL,
    serviceKey: SUPABASE_KEY,
    job: 'telegram-alerts',
    message,
  })
}

async function loadAlertSnoozes() {
  const { SUPABASE_URL, SUPABASE_KEY } = getConfig()
  if (!SUPABASE_URL || !SUPABASE_KEY) return []
  try {
    const rows = await supabaseSelectAll('alert_snoozes?select=user_id,game_key,snoozed_until', {
      orderBy: 'id',
    })
    return Array.isArray(rows) ? rows : []
  } catch (err) {
    console.warn('alert_snoozes unavailable (continuing without snooze filter):', err?.message || err)
    await logSenderError(`alert_snoozes read failed: ${err?.message || err}`)
    return []
  }
}

async function loadPriceIdCache() {
  const { SUPABASE_URL, SUPABASE_KEY } = getConfig()
  if (!SUPABASE_URL || !SUPABASE_KEY) return new Map()
  try {
    const rows = await supabaseSelectAll('game_price_ids?select=*', {
      orderBy: 'normalized_title',
    })
    const map = new Map()
    for (const row of rows || []) {
      map.set(row.normalized_title, row)
    }
    return map
  } catch (err) {
    console.warn('game_price_ids cache unavailable (run migration if needed):', err.message)
    return new Map()
  }
}

async function savePriceIdCache(rows) {
  const { DRY_RUN, SUPABASE_URL, SUPABASE_KEY } = getConfig()
  if (DRY_RUN || !SUPABASE_URL || !SUPABASE_KEY || rows.length === 0) return
  try {
    await supabase(
      'POST',
      'game_price_ids?on_conflict=normalized_title',
      rows,
      'resolution=merge-duplicates,return=minimal'
    )
  } catch (err) {
    console.warn('Could not persist game_price_ids cache:', err.message)
  }
}

async function evaluateItadForTitles(titles, idCacheMap, now) {
  const { ITAD_API_KEY } = getConfig()
  const dealByNormTitle = new Map()
  if (!ITAD_API_KEY || !ITAD_API_KEY.trim()) {
    console.warn('ITAD_API_KEY is missing; skipping live ITAD wishlist price evaluation.')
    return { dealByNormTitle, resolvedRows: [], summary: [] }
  }

  const client = createItadClient({ apiKey: ITAD_API_KEY.trim() })
  const nowMs = now.getTime()
  const resolvedRowsToSave = []
  const idsToFetch = []
  const normToItadId = new Map()
  const summary = []

  for (const rawTitle of titles) {
    const norm = normalizeTitle(rawTitle)
    const cached = idCacheMap.get(norm)
    const resolvedAtMs = cached?.resolved_at ? Date.parse(cached.resolved_at) : 0
    const isFresh = cached
      ? cached.unresolved
        ? nowMs - resolvedAtMs < UNRESOLVED_TTL_MS
        : nowMs - resolvedAtMs < RESOLVED_TTL_MS
      : false

    let itadId = isFresh ? cached.itad_id : null
    if (!isFresh) {
      itadId = await resolveItadId(client, rawTitle)
      const row = {
        normalized_title: norm,
        itad_id: itadId || null,
        steam_app_id: null,
        resolved_at: now.toISOString(),
        unresolved: !itadId,
      }
      resolvedRowsToSave.push(row)
    }

    if (itadId) {
      normToItadId.set(norm, itadId)
      idsToFetch.push(itadId)
    }
  }

  const priceEntries = idsToFetch.length > 0 ? await fetchPrices(client, idsToFetch) : []
  const priceById = new Map(priceEntries.map((p) => [p.id, bestDeal(p)]))

  for (const rawTitle of titles) {
    const norm = normalizeTitle(rawTitle)
    const itadId = normToItadId.get(norm) || null
    const deal = itadId ? priceById.get(itadId) || null : null
    if (deal) {
      dealByNormTitle.set(norm, deal)
    }
    const wouldAlert = deal
      ? shouldAlert({
          price: deal.price,
          regular: deal.regular,
          cut: deal.cut,
          historyLow: deal.historyLow,
          sensitivity: 'good',
        })
      : false

    summary.push({
      title: rawTitle,
      resolvedId: itadId || 'UNRESOLVED',
      bestStore: deal?.store || '-',
      priceINR: deal ? formatInr(deal.price) : '-',
      regularINR: deal ? formatInr(deal.regular) : '-',
      cut: deal ? `${Math.round(deal.cut)}%` : '-',
      lowestEver: deal?.historyLow != null ? formatInr(deal.historyLow) : '-',
      wouldAlert,
    })
  }

  return { dealByNormTitle, resolvedRows: resolvedRowsToSave, summary }
}

export async function runTelegramAlerts(options = {}) {
  const {
    DRY_RUN,
    DEV_ONLY: configDevOnly,
    SUPABASE_URL,
    SUPABASE_KEY,
    TELEGRAM_BOT_TOKEN,
    TELEGRAM_DEV_BOT_TOKEN,
  } = getConfig()
  const DEV_ONLY = typeof options.devOnly === 'boolean' ? options.devOnly : configDevOnly
  if (!DRY_RUN) {
    requireEnv('SUPABASE_URL', SUPABASE_URL)
    requireEnv('SUPABASE_SERVICE_ROLE_KEY', SUPABASE_KEY)
    if (!DEV_ONLY) {
      requireEnv('TELEGRAM_BOT_TOKEN', TELEGRAM_BOT_TOKEN)
    }
  }
  const now = new Date()

  // Standalone DRY_RUN mode when Supabase env vars are not provided
  if (DRY_RUN && (!SUPABASE_URL || !SUPABASE_KEY)) {
    console.log('SENDER_PHASE=dry_run_standalone')
    const epic = await loadJson(new URL('../public/data/epic-free-games.json', import.meta.url))
    const gamerPower = await loadJson(
      new URL('../public/data/gamerpower-free-games.json', import.meta.url)
    )
    const rawWindows = buildWindowsFromSnapshots({ epic, gamerPower, now })
    const windows = resolveFreeGameWindowsWithFirstSeen({
      windows: rawWindows,
      existingWindows: [],
      now,
    })
    const dryRunLog = []
    const stats = { sent: 0, retried: 0, givenUp: 0 }
    for (const window of windows) {
      const end = window.end_at ? new Date(window.end_at) : null
      const candidates = buildFreeGameAlertCandidates(window, 6)
      for (const candidate of candidates) {
        if (candidate.kind === 'day_before' && window.skipFirstAlert) continue
        if (!isAlertDue({ kind: candidate.kind, target: candidate.target, end, candidates, now })) continue
        const payload = buildAlertMessage({
          kind: candidate.kind,
          window,
          now,
          endingHours: 6,
        })
        await deliverTelegramMessage({
          chatId: 'dry-run-chat',
          kind: candidate.kind,
          payload,
          dryRunLog,
          stats,
        })
        stats.sent++
        break
      }
    }
    if (dryRunLog.length > 0) console.table(dryRunLog)
    console.log(`DRY_RUN_SUMMARY windows=${windows.length} wouldSend=${stats.sent} retried=${stats.retried} givenUp=${stats.givenUp}`)
    const idCache = new Map()
    const { summary } = await evaluateItadForTitles(SAMPLE_DRY_RUN_TITLES, idCache, now)
    if (summary.length > 0) console.table(summary)
    return
  }

  console.log('SENDER_PHASE=loading_snapshots')
  const epic = await loadJson(new URL('../public/data/epic-free-games.json', import.meta.url))
  const gamerPower = await loadJson(
    new URL('../public/data/gamerpower-free-games.json', import.meta.url)
  )

  const rawWindows = buildWindowsFromSnapshots({ epic, gamerPower, now })
  const existingWindows = DRY_RUN
    ? []
    : await supabaseSelectAll(
        'free_game_windows?select=game_key,start_at,end_at,updated_at,skip_first_alert',
        { orderBy: 'game_key' }
      )
  if (!DRY_RUN && !Array.isArray(existingWindows)) {
    throw new Error('Failed to read free_game_windows: unexpected response')
  }
  const windows = resolveFreeGameWindowsWithFirstSeen({
    windows: rawWindows,
    existingWindows,
    now,
  })
  const dbWindows = windows.map((w) => ({
    game_key: w.game_key,
    title: w.title,
    normalized_title: w.normalized_title,
    platform: w.platform,
    source: w.source,
    start_at: w.start_at,
    end_at: w.end_at,
    skip_first_alert: Boolean(w.skipFirstAlert),
    link: w.link,
    image: w.image,
    updated_at: w.updated_at,
  }))

  if (!DRY_RUN && !DEV_ONLY && dbWindows.length > 0) {
    console.log('SENDER_PHASE=upserting_free_game_windows')
    await supabase(
      'POST',
      'free_game_windows?on_conflict=game_key',
      dbWindows,
      'resolution=merge-duplicates,return=minimal'
    )
  }

  const dryRunLog = []
  const deliveryStats = { sent: 0, retried: 0, givenUp: 0 }
  const rateLimiter = createRateLimiter({ perChatMs: 1100, minGlobalGapMs: 50 })

  const [settings, connections, library, wishlistRows, sentAlerts, dismissedRows, idCacheMap, snoozeRows] = await Promise.all([
    supabaseSelectAll('notification_settings?select=*', { orderBy: 'user_id' }),
    supabaseSelectAll('telegram_connections?select=*&active=eq.true', { orderBy: 'id' }),
    supabaseSelectAll('saved_games?select=user_id,title,normalized_title,platform,list_type&list_type=eq.library', { orderBy: 'id' }),
    supabaseSelectAll('saved_games?select=id,user_id,title,normalized_title,platform,image,notify,last_alerted_at,last_alerted_discount,last_alerted_price,alert_count_this_week,alert_week_start&list_type=eq.wishlist', { orderBy: 'id' }),
    supabaseSelectAll('sent_alerts?select=*', { orderBy: 'id' }),
    supabaseSelectAll('dismissed_free_alerts?select=user_id,game_key,window_start', { orderBy: 'id' }),
    loadPriceIdCache(),
    loadAlertSnoozes(),
  ])
  if (
    !Array.isArray(settings) ||
    !Array.isArray(connections) ||
    !Array.isArray(library) ||
    !Array.isArray(wishlistRows) ||
    !Array.isArray(sentAlerts) ||
    !Array.isArray(dismissedRows)
  ) {
    throw new Error('Failed to read required alert state tables from Supabase')
  }
  const activeConnections = filterConnectionsForMode(connections, { devOnly: DEV_ONLY })
  const settingsByUser = new Map(settings.map((item) => [item.user_id, item]))
  const effectiveSettings = activeConnections.map((connection) => {
    const existing = settingsByUser.get(connection.user_id)
    if (existing) return existing
    return {
      user_id: connection.user_id,
      enabled: true,
      mode: 'all',
      platforms: [],
      ending_hours: 6,
      alert_sensitivity: 'good',
    }
  })
  console.log(`SENDER_PHASE=settings_loaded settings=${settings.length} effective=${effectiveSettings.length} connections=${activeConnections.length}`)

  const ownedTitlesByUser = new Map()
  for (const game of library) {
    if (!ownedTitlesByUser.has(game.user_id)) {
      ownedTitlesByUser.set(game.user_id, new Set())
    }
    ownedTitlesByUser
      .get(game.user_id)
      .add(normalizeOwnedTitle(game.title || game.normalized_title))
  }

  const wishlistTitlesByUser = new Map()
  const wishlistGamesByUser = new Map()
  for (const game of wishlistRows) {
    if (!wishlistTitlesByUser.has(game.user_id)) {
      wishlistTitlesByUser.set(game.user_id, new Set())
      wishlistGamesByUser.set(game.user_id, [])
    }
    wishlistTitlesByUser
      .get(game.user_id)
      .add(normalizeOwnedTitle(game.title || game.normalized_title))
    wishlistGamesByUser.get(game.user_id).push(game)
  }
  const sentKeys = buildSentAlertKeySet(sentAlerts)
  const dismissedKeys = buildDismissedFreeAlertKeySet(dismissedRows)

  const sentInRun = new Set()
  const loggedExpiredQuietGames = new Set()

  for (const setting of effectiveSettings) {
    if (!setting.enabled) continue
    const connection = activeConnections.find((item) => item.user_id === setting.user_id)
    if (!connection) continue
    const { bot, token: userBotToken } = selectBotTokenForUser(connection, {
      mainToken: TELEGRAM_BOT_TOKEN,
      devToken: TELEGRAM_DEV_BOT_TOKEN,
    })
    if (!DRY_RUN && !userBotToken) {
      console.warn(`[WARN] Missing bot token for user=${setting.user_id} (bot=${bot}); skipping`)
      await logSenderError(`Missing bot token for bot=${bot}`)
      continue
    }
    let userInQuietHours = false
    try {
      userInQuietHours = Boolean(
        setting.quiet_enabled &&
        isInQuietHours(now, setting.timezone, setting.quiet_start, setting.quiet_end)
      )
    } catch (err) {
      console.warn('[WARN] Quiet hours check failed (failing open):', err?.message || err)
      await logSenderError(`Quiet hours check failed: ${err?.message || err}`)
    }
    const ownedTitles = ownedTitlesByUser.get(setting.user_id) || new Set()

    for (const window of windows) {
      const wishedTitles = wishlistTitlesByUser.get(setting.user_id) || new Set()
      if (!shouldSendFreeGameForUser({ setting, window, ownedTitles, wishlistTitles: wishedTitles })) continue

      let snoozed = false
      try {
        snoozed = isSnoozed(snoozeRows, setting.user_id, window.game_key, now)
      } catch (err) {
        console.warn('[WARN] Snooze check failed (failing open):', err?.message || err)
        await logSenderError(`Snooze check failed: ${err?.message || err}`)
      }
      if (snoozed) continue

      const end = window.end_at ? new Date(window.end_at) : null
      const candidateAlerts = buildFreeGameAlertCandidates(window, setting.ending_hours)
      if (userInQuietHours && end && Number.isFinite(end.getTime()) && end.getTime() <= now.getTime()) {
        const windowStart = resolveWindowStart(window)
        const isDismissed = isFreeAlertDismissed({
          dismissedKeys,
          userId: setting.user_id,
          window,
          windowStart,
        })
        const hasUnsentCandidate = candidateAlerts.some((c) => {
          if (c.kind === 'day_before' && window.skipFirstAlert) return false
          return !hasAlreadySentAlert({
            sentKeys,
            userId: setting.user_id,
            window,
            windowStart,
            alertKind: c.kind,
          })
        })
        if (!isDismissed && hasUnsentCandidate && !loggedExpiredQuietGames.has(window.game_key)) {
          loggedExpiredQuietGames.add(window.game_key)
          await logSenderError(`Free game ${window.game_key} expired during quiet hours; skipped as expired`)
        }
        continue
      }
      if (userInQuietHours) continue

      for (const candidate of candidateAlerts) {
        if (candidate.kind === 'day_before' && window.skipFirstAlert) continue
        if (!isAlertDue({
          kind: candidate.kind,
          target: candidate.target,
          end,
          candidates: candidateAlerts,
          now,
        })) continue

        const runKey = `${setting.user_id}|${window.dedupe_key}|${candidate.kind}`
        if (sentInRun.has(runKey)) continue

        const windowStart = resolveWindowStart(window)
        if (isFreeAlertDismissed({
          dismissedKeys,
          userId: setting.user_id,
          window,
          windowStart,
        })) continue

        if (hasAlreadySentAlert({
          sentKeys,
          userId: setting.user_id,
          window,
          windowStart,
          alertKind: candidate.kind,
        })) continue

        let actionTokens = null
        if (!DRY_RUN) {
          const claimToken = generateActionToken()
          const dismissToken = generateActionToken()
          const expiresAt = computeActionTokenExpiry({ window, now })
          const baseRow = {
            user_id: setting.user_id,
            game_key: window.game_key,
            window_start: windowStart,
            title: window.title,
            platform: window.platform || '',
            image: window.image || null,
            source: window.source || window.store || null,
            expires_at: expiresAt,
          }
          try {
            await supabase(
              'POST',
              'telegram_alert_actions',
              [
                { ...baseRow, token: claimToken, action: 'claim' },
                { ...baseRow, token: dismissToken, action: 'dismiss' },
              ],
              'return=minimal'
            )
            actionTokens = { claimToken, dismissToken }
          } catch (err) {
            console.warn(
              `[WARN] Could not store telegram_alert_actions tokens for ${window.game_key}:`,
              err?.message || err
            )
          }
        }

        const payload = buildAlertMessage({
          kind: candidate.kind,
          window,
          now,
          endingHours: setting.ending_hours,
          actionTokens,
        })
        const result = await deliverTelegramMessage({
          chatId: connection.chat_id,
          kind: candidate.kind,
          payload,
          dryRunLog,
          stats: deliveryStats,
          rateLimiter,
          botToken: userBotToken,
          telegramBot: bot,
        })
        if (!result.ok) continue

        deliveryStats.sent++
        sentInRun.add(runKey)
        const sentKey = `${setting.user_id}|${window.game_key}|${windowStart}|${candidate.kind}`
        if (!DRY_RUN) {
          try {
            await supabase(
              'POST',
              'sent_alerts?on_conflict=user_id,game_key,window_start,alert_kind',
              [{
                user_id: setting.user_id,
                game_key: window.game_key,
                window_start: windowStart,
                alert_kind: candidate.kind,
              }],
              'resolution=ignore-duplicates,return=minimal'
            )
          } catch (err) {
            if (String(err?.message || '').includes('23505')) {
              console.warn(
                `[WARN] Duplicate sent_alerts row skipped (23505) kind=${candidate.kind}`
              )
            } else if (bot === 'dev') {
              console.warn(
                `[WARN] Failed to record sent_alerts for dev user=${setting.user_id}: ${err?.message || err}`
              )
            } else {
              throw err
            }
          }
        }
        sentKeys.add(sentKey)
        sentAlerts.push({
          user_id: setting.user_id,
          game_key: window.game_key,
          window_start: windowStart,
          alert_kind: candidate.kind,
          sent_at: now.toISOString(),
        })
        // Never send one user two free-game alerts for the same game in one run
        break
      }
    }
  }

  console.log(`Processed ${windows.length} free-game windows`)

  // ─── Process Wishlist Price Drop Deals (ITAD INR) ───────────────────────────
  console.log('SENDER_PHASE=evaluating_wishlist_deals')

  const activeUserIds = new Set(
    effectiveSettings
      .filter((s) => s.enabled && activeConnections.some((c) => c.user_id === s.user_id))
      .map((s) => s.user_id)
  )

  const uniqueTitlesByNorm = new Map()
  for (const game of wishlistRows) {
    if (!activeUserIds.has(game.user_id)) continue
    const userOwned = ownedTitlesByUser.get(game.user_id) || new Set()
    const setting = effectiveSettings.find((item) => item.user_id === game.user_id)
    if (!shouldSendWishlistDealForUser({ setting, game, ownedTitles: userOwned })) continue
    if (isConsoleGame(game.platform)) continue
    const norm = normalizeTitle(game.normalized_title || game.title)
    if (!uniqueTitlesByNorm.has(norm)) {
      uniqueTitlesByNorm.set(norm, game.title)
    }
  }

  const { dealByNormTitle, resolvedRows, summary } = await evaluateItadForTitles(
    [...uniqueTitlesByNorm.values()],
    idCacheMap,
    now
  )
  if (!DEV_ONLY) {
    await savePriceIdCache(resolvedRows)
  }

  if (DRY_RUN) console.log(`DRY_RUN_LOOKUP_SUMMARY titles=${summary.length}`)

  let wishlistAlertsSent = 0
  for (const setting of effectiveSettings) {
    if (!setting.enabled) continue
    const connection = activeConnections.find((item) => item.user_id === setting.user_id)
    if (!connection) continue
    const { bot, token: userBotToken } = selectBotTokenForUser(connection, {
      mainToken: TELEGRAM_BOT_TOKEN,
      devToken: TELEGRAM_DEV_BOT_TOKEN,
    })
    if (!DRY_RUN && !userBotToken) {
      console.warn(`[WARN] Missing bot token for user=${setting.user_id} (bot=${bot}); skipping`)
      continue
    }

    const userWishlist = wishlistGamesByUser.get(setting.user_id) || []
    let wishlistQuiet = false
    try {
      wishlistQuiet = Boolean(
        setting.quiet_enabled &&
        isInQuietHours(now, setting.timezone, setting.quiet_start, setting.quiet_end)
      )
    } catch {
      wishlistQuiet = false
    }
    if (wishlistQuiet) continue
    const ownedTitles = ownedTitlesByUser.get(setting.user_id) || new Set()
    const sensitivity = setting.alert_sensitivity || 'good'
    const sentWishlistTitles = new Set()

    for (const game of userWishlist) {
      if (!shouldSendWishlistDealForUser({ setting, game, ownedTitles })) continue
      if (isConsoleGame(game.platform)) continue
      const ownedTitleKey = normalizeOwnedTitle(game.title || game.normalized_title)
      if (sentWishlistTitles.has(ownedTitleKey)) continue
      const normTitle = normalizeTitle(game.normalized_title || game.title)
      if (isOwnedTitle(ownedTitles, game.title || game.normalized_title)) continue

      const deal = dealByNormTitle.get(normTitle)
      const expiredDeal = isExpiredDeal(deal, now)
      if (deal && !expiredDeal && (deal.price === 0 || Number(deal.cut) >= 15)) {
        const adaptedDeal = {
          isFree: deal.price === 0 || Number(deal.cut) >= 100,
          salePrice: deal.price,
          price: deal.price,
          savings: deal.cut,
          lowestPrice: deal.historyLow,
        }

        const decision = shouldSendWishlistAlert({
          gameRecord: game,
          deal: adaptedDeal,
          sensitivity,
          cheapestEver: deal.historyLow,
          now,
        })

        if (decision.shouldAlert) {
          sentWishlistTitles.add(ownedTitleKey)
          const discountPercent = Math.round(Number(deal.cut))
          const payload = buildAlertMessage({
            kind: 'wishlist_deal',
            title: game.title,
            image: game.image,
            platform: game.platform,
            deal,
            discountPercent,
            now,
          })

          const result = await deliverTelegramMessage({
            chatId: connection.chat_id,
            kind: 'wishlist_deal',
            payload,
            dryRunLog,
            stats: deliveryStats,
            rateLimiter,
            botToken: userBotToken,
            telegramBot: bot,
          })
          if (result.ok) {
            deliveryStats.sent++
            wishlistAlertsSent++
            if (!DRY_RUN) {
              const rowsForGame = userWishlist.filter(
                (item) => normalizeOwnedTitle(item.title || item.normalized_title) === ownedTitleKey
              )
              for (const row of rowsForGame) {
                await supabase(
                  'PATCH',
                  `saved_games?id=eq.${row.id}`,
                  {
                    last_alerted_at: now.toISOString(),
                    last_alerted_discount: discountPercent,
                    last_alerted_price: Number(deal.price),
                    alert_count_this_week: decision.currentWeekCount,
                    alert_week_start: decision.isNewWeek ? now.toISOString() : row.alert_week_start,
                  },
                  'return=minimal'
                ).catch(async (err) => {
                  console.error('Error updating saved game alert state:', err.message)
                  await logSenderError(`Wishlist alert state update failed: ${err?.message || err}`)
                })
              }
            }
          }
        }
      } else if (
        !DRY_RUN &&
        game.last_alerted_at &&
        (expiredDeal || !deal || Number(deal.cut) < 15)
      ) {
        await supabase(
          'PATCH',
          `saved_games?id=eq.${game.id}`,
          {
            last_alerted_discount: null,
            last_alerted_price: null,
          },
          'return=minimal'
        ).catch(async (err) => {
          console.warn('[WARN] Failed to reset saved game alert state:', err?.message || err)
          await logSenderError(`Wishlist alert reset failed: ${err?.message || err}`)
        })
      }
    }
  }

  if (DRY_RUN && dryRunLog.length > 0) {
    console.table(dryRunLog)
  }
  console.log(
    `Processed wishlist deals, sent=${deliveryStats.sent} wishlistAlerts=${wishlistAlertsSent} retried=${deliveryStats.retried} givenUp=${deliveryStats.givenUp}`
  )

  if (!DRY_RUN && !DEV_ONLY) {
    try {
      await supabase(
        'DELETE',
        `telegram_alert_actions?expires_at=lt.${encodeURIComponent(now.toISOString())}`,
        undefined,
        'return=minimal'
      )
    } catch (err) {
      console.warn('[WARN] Failed to clean expired telegram_alert_actions:', err?.message || err)
      await logSenderError(`Expired action token cleanup failed: ${err?.message || err}`)
    }

    await pruneErrorLog({ supabaseUrl: SUPABASE_URL, serviceKey: SUPABASE_KEY, now })

    try {
      const finishedAt = new Date().toISOString()
      await supabase(
        'POST',
        'job_health?on_conflict=job_name',
        [{
          job_name: 'telegram-alerts',
          last_success_at: finishedAt,
          updated_at: finishedAt,
        }],
        'resolution=merge-duplicates,return=minimal'
      )
    } catch (err) {
      console.error('[WARN] Failed to record job_health for telegram-alerts:', err?.message || err)
      await logSenderError(`job_health write failed: ${err?.message || err}`)
    }
  }
}

const isMainModule =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href

if (isMainModule) {
  runTelegramAlerts().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
