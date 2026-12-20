import { cleanTitle, dedupeKey, isMobile } from '../../src/lib/freeGames.js'

export function parseUtc(value) {
  if (!value || value === 'N/A') return null
  const date = new Date(String(value).replace(' ', 'T') + (String(value).includes('T') ? '' : 'Z'))
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export function normalizeTitle(value = '') {
  return String(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim()
}

export function normalizeOwnedTitle(value = '') {
  const title = String(value)
    .replace(/\b(part|episode|chapter)\s+(i{1,3}|iv|v)\b/gi, (_, kind, numeral) => {
      const number = { i: '1', ii: '2', iii: '3', iv: '4', v: '5' }[numeral.toLowerCase()]
      return `${kind} ${number}`
    })
    .replace(
      /(?:[\s:–—-]+)(?:the\s+)?(?:game of the year|goty|definitive|deluxe|ultimate|complete|collector'?s|enhanced|remastered|remaster|special|gold|legendary|standard)(?:\s+edition)?$/i,
      ''
    )
    .replace(
      /(?:[:–—-]\s*)[^:–—-]*(?:\b(?:dlc|expansion(?:\s+pack)?|add[- ]?on|season pass)\b).*$/i,
      ''
    )
    .replace(
      /(?:[\s:–—-]+)(?:dlc|expansion(?:\s+pack)?|add[- ]?on|season pass)\b.*$/i,
      ''
    )
  return normalizeTitle(title)
}

export function isOwnedTitle(ownedTitles, title) {
  return Boolean(ownedTitles?.has(normalizeOwnedTitle(title)))
}

function matchesSelectedPlatform(setting, platform) {
  if (setting?.mode !== 'platform') return true
  const selected = Array.isArray(setting.platforms) ? setting.platforms : []
  const normalizedPlatform = String(platform || '').toLowerCase()
  return selected.some((item) =>
    normalizedPlatform.includes(String(item || '').toLowerCase().replace('.io', ''))
  )
}

export function shouldSendFreeGameForUser({ setting, window, ownedTitles, wishlistTitles }) {
  if (!setting?.enabled || isOwnedTitle(ownedTitles, window?.title || window?.normalized_title)) {
    return false
  }
  if (
    setting.mode === 'wishlist' &&
    !isOwnedTitle(wishlistTitles, window?.title || window?.normalized_title)
  ) {
    return false
  }
  return matchesSelectedPlatform(setting, window?.platform)
}

export function shouldSendWishlistDealForUser({ setting, game, ownedTitles }) {
  if (!setting?.enabled || game?.notify === false || isOwnedTitle(ownedTitles, game?.title)) {
    return false
  }
  return matchesSelectedPlatform(setting, game?.platform || 'PC')
}

const SHORT_OFFER_THRESHOLD_MS = 72 * 60 * 60 * 1000

export function buildFreeGameAlertCandidates(window, endingHours = 6) {
  const candidates = []
  const start = window?.start_at ? new Date(window.start_at) : null
  const end = window?.end_at ? new Date(window.end_at) : null
  const hasStart = Boolean(start && Number.isFinite(start.getTime()))
  const hasEnd = Boolean(end && Number.isFinite(end.getTime()))

  if (hasStart) {
    // Note: 'day_before' is kept as the internal alert_kind for DB compatibility,
    // and now means "free now" (fires at start_at, never before).
    candidates.push({
      kind: 'day_before',
      target: new Date(start.getTime()),
    })
    if (hasEnd && end.getTime() - start.getTime() >= SHORT_OFFER_THRESHOLD_MS) {
      candidates.push({
        kind: 'mid_window',
        target: new Date(start.getTime() + (end.getTime() - start.getTime()) / 2),
      })
    }
  }
  if (hasEnd) {
    candidates.push({
      kind: 'ending_soon',
      target: new Date(end.getTime() - Number(endingHours || 6) * 60 * 60 * 1000),
    })
  }
  return candidates
}

export function isExpiredDeal(deal, now = new Date()) {
  if (!deal?.expiry) return false
  const expiryMs = new Date(deal.expiry).getTime()
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  return Number.isFinite(expiryMs) && Number.isFinite(nowMs) && expiryMs <= nowMs
}

export function istLabel(value) {
  if (!value) return 'time TBA'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export function computeHoursLeft(endAt, now = new Date()) {
  if (!endAt) return 1
  const endMs = endAt instanceof Date ? endAt.getTime() : new Date(endAt).getTime()
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  if (Number.isNaN(endMs) || Number.isNaN(nowMs)) return 1
  return Math.max(1, Math.ceil((endMs - nowMs) / 3600000))
}

export function getUrlHost(url) {
  if (!url || typeof url !== 'string') return ''
  try {
    return new URL(url).host
  } catch {
    return ''
  }
}

export function buildWindowsFromSnapshots({ epic = {}, gamerPower = {}, now = new Date() } = {}) {
  const mergedByKey = new Map()
  const nowIso = (now instanceof Date ? now : new Date(now)).toISOString()

  const addOrMerge = (incoming) => {
    const key = incoming.dedupe_key
    if (!key) return
    const existing = mergedByKey.get(key)
    if (!existing) {
      mergedByKey.set(key, {
        ...incoming,
        legacy_keys: incoming.legacy_game_key ? [incoming.legacy_game_key] : [],
      })
      return
    }

    const legacyKeys = new Set(existing.legacy_keys)
    if (incoming.legacy_game_key) legacyKeys.add(incoming.legacy_game_key)

    // Prefer Epic window (it has start_at and end_at); fill missing fields from GamerPower
    const existingIsEpic = existing.source === 'Epic Games Store'
    const incomingIsEpic = incoming.source === 'Epic Games Store'

    if (!existingIsEpic && incomingIsEpic) {
      mergedByKey.set(key, {
        ...incoming,
        link: incoming.link || existing.link,
        platform: incoming.platform || existing.platform,
        image: incoming.image || existing.image,
        store: incoming.store || existing.store,
        worth: incoming.worth || existing.worth,
        legacy_keys: [...legacyKeys],
      })
    } else {
      mergedByKey.set(key, {
        ...existing,
        link: existing.link || incoming.link,
        platform: existing.platform || incoming.platform,
        image: existing.image || incoming.image,
        store: existing.store || incoming.store,
        worth: existing.worth || incoming.worth,
        legacy_keys: [...legacyKeys],
      })
    }
  }

  for (const game of [...(epic.current || []), ...(epic.upcoming || [])]) {
    const title = cleanTitle(game?.title)
    const dKey = dedupeKey(title)
    if (!title || !dKey) continue
    addOrMerge({
      dedupe_key: dKey,
      game_key: `title:${dKey}`,
      legacy_game_key: `epic:${game.id}:${game.startDate}:${game.endDate}`,
      title,
      normalized_title: normalizeTitle(title),
      platform: 'Epic',
      source: 'Epic Games Store',
      store: 'Epic Games Store',
      start_at: game.startDate || null,
      end_at: game.endDate || null,
      link:
        game.slug && !/^[0-9a-f-]{30,}$/i.test(game.slug)
          ? `https://store.epicgames.com/en-US/p/${game.slug}`
          : '',
      image: game.image || '',
      worth: game.worth || null,
      updated_at: nowIso,
    })
  }

  for (const game of gamerPower.games || []) {
    if (!game || typeof game !== 'object') continue
    if (isMobile(game)) continue
    if (String(game.type || '').trim().toLowerCase() !== 'game') continue

    const title = cleanTitle(game.title)
    const dKey = dedupeKey(title)
    if (!title || !dKey) continue

    const end = parseUtc(game.end_date)
    addOrMerge({
      dedupe_key: dKey,
      game_key: `title:${dKey}`,
      legacy_game_key: `gamerpower:${game.id}:${end || 'unknown'}`,
      title,
      normalized_title: normalizeTitle(title),
      platform: game.platforms || 'PC',
      source: 'GamerPower',
      store: game.store || 'GamerPower',
      start_at: null,
      end_at: end,
      link: game.open_giveaway_url || game.gamerpower_url || 'https://www.gamerpower.com',
      image: game.thumbnail || '',
      worth: game.worth || null,
      updated_at: nowIso,
    })
  }

  return [...mergedByKey.values()]
}

export function resolveFreeGameWindowsWithFirstSeen({
  windows = [],
  existingWindows = [],
  now = new Date(),
} = {}) {
  const nowDate = now instanceof Date ? now : new Date(now)
  const nowMs = nowDate.getTime()
  const nowIso = nowDate.toISOString()
  const existingByKey = new Map(
    (existingWindows || []).filter((w) => w?.game_key).map((w) => [w.game_key, w])
  )
  const isFirstDeployment = existingByKey.size === 0

  return (windows || []).map((w) => {
    if (w.start_at) {
      return { ...w, skipFirstAlert: false }
    }
    // Missing start_at (e.g. GamerPower): require a valid future end_at to alert
    const endMs = w.end_at ? Date.parse(w.end_at) : NaN
    if (!Number.isFinite(endMs) || endMs <= nowMs) {
      return { ...w, skipFirstAlert: true }
    }

    const existing = existingByKey.get(w.game_key)
    if (existing) {
      const prevEndMs = existing.end_at ? Date.parse(existing.end_at) : NaN
      if (Number.isFinite(prevEndMs) && prevEndMs <= nowMs) {
        // Previous giveaway ended; treat this as a genuinely new giveaway
        return { ...w, start_at: nowIso, skipFirstAlert: false }
      }
      if (existing.start_at) {
        // Preserve original first_seen start_at and persisted skip_first_alert even if end_at changed
        return {
          ...w,
          start_at: existing.start_at,
          skipFirstAlert: Boolean(existing.skip_first_alert),
        }
      }
      // First deployment backfill: row existed before start_at tracking — do not blast users
      return {
        ...w,
        start_at: existing.updated_at || nowIso,
        skipFirstAlert: true,
      }
    }

    // Empty table (first deployment): record live games without blasting users
    if (isFirstDeployment) {
      return { ...w, start_at: nowIso, skipFirstAlert: true }
    }

    // Brand-new GamerPower giveaway: record first_seen as start_at and alert now
    return { ...w, start_at: nowIso, skipFirstAlert: false }
  })
}

export function normalizeWindowStart(value) {
  if (!value) return '1970-01-01T00:00:00.000Z'
  const ms = new Date(value).getTime()
  return Number.isNaN(ms) ? '1970-01-01T00:00:00.000Z' : new Date(ms).toISOString()
}

export function resolveWindowStart(window) {
  if (window?.start_at) return normalizeWindowStart(window.start_at)
  if (window?.end_at) return normalizeWindowStart(window.end_at)
  return '1970-01-01T00:00:00.000Z'
}

export function buildSentAlertKeySet(sentAlerts = []) {
  const set = new Set()
  for (const alert of sentAlerts || []) {
    if (!alert) continue
    const ws = normalizeWindowStart(alert.window_start)
    set.add(`${alert.user_id}|${alert.game_key}|${ws}|${alert.alert_kind}`)
  }
  return set
}

export function generateActionToken() {
  const bytes = new Uint8Array(16) // 128 bits
  globalThis.crypto.getRandomValues(bytes)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function computeActionTokenExpiry({ window, now = new Date() } = {}) {
  const endMs = window?.end_at ? Date.parse(window.end_at) : NaN
  if (Number.isFinite(endMs)) {
    return new Date(endMs + 24 * 60 * 60 * 1000).toISOString()
  }
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now)
  const baseMs = Number.isFinite(nowMs) ? nowMs : Date.now()
  return new Date(baseMs + 14 * 24 * 60 * 60 * 1000).toISOString()
}

export function buildDismissedFreeAlertKeySet(dismissedRows = []) {
  const set = new Set()
  for (const row of dismissedRows || []) {
    if (!row) continue
    const ws = normalizeWindowStart(row.window_start)
    set.add(`${row.user_id}|${row.game_key}|${ws}`)
  }
  return set
}

export function isFreeAlertDismissed({ dismissedKeys, userId, window, windowStart }) {
  if (!dismissedKeys || !window) return false
  const windowStarts = [normalizeWindowStart(windowStart)]
  if (window.end_at) {
    const legacyEndStart = normalizeWindowStart(window.end_at)
    if (!windowStarts.includes(legacyEndStart)) {
      windowStarts.push(legacyEndStart)
    }
  }
  const keys = [window.game_key, ...(window.legacy_keys || [])]
  for (const ws of windowStarts) {
    for (const key of keys) {
      if (dismissedKeys.has(`${userId}|${key}|${ws}`)) {
        return true
      }
    }
  }
  return false
}

export function hasAlreadySentAlert({ sentKeys, userId, window, windowStart, alertKind }) {
  if (!sentKeys || !window) return false
  const windowStarts = [normalizeWindowStart(windowStart)]
  if (window.end_at) {
    const legacyEndStart = normalizeWindowStart(window.end_at)
    if (!windowStarts.includes(legacyEndStart)) {
      windowStarts.push(legacyEndStart)
    }
  }
  const keys = [window.game_key, ...(window.legacy_keys || [])]
  for (const ws of windowStarts) {
    for (const key of keys) {
      if (sentKeys.has(`${userId}|${key}|${ws}|${alertKind}`)) {
        return true
      }
    }
  }
  return false
}

export function shouldSkipMidWindowForRecentLateDayBefore({
  sentAlerts = [],
  userId,
  window,
  windowStart,
  now = new Date(),
  withinHours = 12,
}) {
  if (!window?.start_at) return false
  const startMs = new Date(window.start_at).getTime()
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  if (Number.isNaN(startMs) || Number.isNaN(nowMs)) return false

  const ws = normalizeWindowStart(windowStart)
  const validKeys = new Set([window.game_key, ...(window.legacy_keys || [])])
  const withinMs = withinHours * 60 * 60 * 1000

  for (const alert of sentAlerts || []) {
    if (!alert || alert.user_id !== userId || alert.alert_kind !== 'day_before') continue
    if (!validKeys.has(alert.game_key)) continue
    if (normalizeWindowStart(alert.window_start) !== ws) continue
    const sentAtMs = alert.sent_at ? new Date(alert.sent_at).getTime() : NaN
    if (Number.isNaN(sentAtMs)) continue
    // Late day_before (sent after start_at) within the previous 12 hours
    if (sentAtMs >= startMs && nowMs - sentAtMs >= 0 && nowMs - sentAtMs < withinMs) {
      return true
    }
  }
  return false
}

const escapeTelegramHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

function validHttpsUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null
    return url.href
  } catch {
    return null
  }
}

function formatIstDateTime(value) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h12',
  }).formatToParts(date)
  const part = (type) => parts.find((item) => item.type === type)?.value || ''
  return `${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')} ${part('dayPeriod').toUpperCase()} IST`
}

export function formatTimeLeft(endAt, now) {
  const endMs = new Date(endAt).getTime()
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  if (!Number.isFinite(endMs) || !Number.isFinite(nowMs) || endMs <= nowMs) return ''
  if (endMs - nowMs < 3600000) return 'Under 1 hour left'
  const hours = Math.ceil((endMs - nowMs) / 3600000)
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} left`
  const days = Math.floor(hours / 24)
  const remainingHours = hours % 24
  if (!remainingHours) return `${days} ${days === 1 ? 'day' : 'days'} left`
  return `${days}d ${remainingHours}h left`
}

function formatWorth(worth) {
  if (worth && typeof worth === 'object') {
    const amount = Number(worth.amount)
    if (!Number.isFinite(amount) || amount <= 0) return ''
    const currency = String(worth.currency || '').toUpperCase()
    if (!/^[A-Z]{3}$/.test(currency)) return ''
    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency,
        minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
        maximumFractionDigits: 2,
      }).format(amount)
    } catch {
      return ''
    }
  }
  if (typeof worth !== 'string') return ''
  const text = worth.trim().slice(0, 80)
  const amount = Number(text.replace(/[^\d.-]/g, ''))
  if (!text || !Number.isFinite(amount) || amount <= 0) return ''
  return /[$₹€£]|\b(?:INR|USD|EUR|GBP)\b/i.test(text) ? text : ''
}

function formatDealPrice(value, currency = 'INR') {
  if (value === null || value === undefined || value === '') return ''
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount < 0) return ''
  if (amount === 0) return 'FREE'
  const code = /^[A-Z]{3}$/.test(String(currency).toUpperCase())
    ? String(currency).toUpperCase()
    : 'INR'
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return ''
  }
}

function getPlatformLabel(platform = '') {
  const value = String(platform).toLowerCase()
  const labels = []
  if (/\bpc\b|windows|linux|mac|steam|epic|gog/.test(value)) labels.push('PC')
  if (/playstation|\bps[345]\b/.test(value)) labels.push('PlayStation')
  if (/\bxbox\b/.test(value)) labels.push('Xbox')
  return labels.length ? [...new Set(labels)].join(' / ') : 'PC'
}

function getAlertLabel({ kind, window, now }) {
  if (kind === 'wishlist_deal' || kind === 'price_drop') return 'PRICE DROP'
  if (kind === 'day_before') return 'FREE NOW'
  if (kind === 'mid_window') return 'STILL FREE'
  if (kind === 'ending_soon') {
    const hours = computeHoursLeft(window?.end_at, now)
    return `ENDING IN ${hours} ${hours === 1 ? 'HOUR' : 'HOURS'}`
  }
  return 'FREE NOW'
}

function buildMessageText({ alert, title, store, platform, priceLines, endAt, limit }) {
  const { kind, window, now } = alert
  const label = getAlertLabel({
    kind,
    window,
    now,
  })
  const lines = [
    label,
    `<b>${escapeTelegramHtml(title)}</b>`,
    `${escapeTelegramHtml(store)} - ${escapeTelegramHtml(platform)}`,
    ...priceLines.map(escapeTelegramHtml),
  ]
  if (endAt && formatTimeLeft(endAt, now)) {
    lines.push(`🔴 ${formatTimeLeft(endAt, now)} · Ends ${formatIstDateTime(endAt)}`)
  } else if (endAt && formatIstDateTime(endAt)) {
    lines.push(`Ends ${formatIstDateTime(endAt)}`)
  }

  const fullText = lines.join('\n')
  if (fullText.length <= limit) return fullText

  const titleChars = [...String(title)]
  let low = 0
  let high = titleChars.length
  let best = ''
  while (low <= high) {
    const middle = Math.floor((low + high) / 2)
    const shortenedTitle = `${titleChars.slice(0, middle).join('')}${middle < titleChars.length ? '…' : ''}`
    const candidate = lines
      .map((line, index) => (index === 1 ? `<b>${escapeTelegramHtml(shortenedTitle)}</b>` : line))
      .join('\n')
    if (candidate.length <= limit) {
      best = candidate
      low = middle + 1
    } else {
      high = middle - 1
    }
  }
  return best || lines.slice(0, 3).join('\n').slice(0, limit)
}

export function buildAlertMessage(alert) {
  const kind = alert?.kind || alert?.type || ''
  const isDeal = kind === 'wishlist_deal' || kind === 'price_drop' || alert?.type === 'deal'
  const window = alert?.window || alert?.game || {}
  const deal = alert?.deal || {}
  const title = String(alert?.title || window.title || 'Game')
  const store = String(
    (isDeal ? deal.store : window.store || window.source) ||
      (String(window.platform || '').toLowerCase() === 'epic' ? 'Epic Games Store' : 'Store')
  ).slice(0, 100)
  const platform = getPlatformLabel(isDeal ? alert?.platform || 'PC' : window.platform)
  const now = alert?.now || new Date()
  const image = validHttpsUrl(isDeal ? alert?.image : window.image)
  let priceLines = []
  const endAt = isDeal ? deal.expiry : window.end_at

  if (isDeal) {
    const oldPrice =
      Number(deal.regular) > 0 ? formatDealPrice(deal.regular, deal.currency) : ''
    const newPrice = formatDealPrice(deal.price, deal.currency)
    const discount = Number(deal.cut ?? alert?.discountPercent)
    const discountText = Number.isFinite(discount) ? ` (-${Math.round(discount)}%)` : ''
    if (newPrice) {
      priceLines.push(oldPrice ? `Was ${oldPrice}, now ${newPrice}${discountText}` : `Now ${newPrice}${discountText}`)
    }
    const historyLow = Number(deal.historyLow)
    const currentPrice = Number(deal.price)
    if (
      deal.isLowestEver === true ||
      (deal.historyLow != null &&
        Number.isFinite(historyLow) &&
        Number.isFinite(currentPrice) &&
        currentPrice <= historyLow)
    ) {
      priceLines.push('Lowest ever')
    }
  } else {
    const worth = formatWorth(window.worth)
    if (worth) priceLines.push(`Normally ${worth}, now FREE`)
    else priceLines.push('Now FREE')
  }

  const storeUrl = validHttpsUrl(isDeal ? deal.url : window.link)
  const buttons = []
  if (storeUrl) buttons.push({ text: isDeal ? 'View deal' : 'Claim now', url: storeUrl })
  buttons.push({ text: 'Open WishRadar', url: 'https://wishradar.vercel.app' })
  const inlineKeyboard = [buttons]
  if (!isDeal && alert?.actionTokens?.claimToken && alert?.actionTokens?.dismissToken) {
    inlineKeyboard.push([
      { text: 'I claimed it', callback_data: `c:${alert.actionTokens.claimToken}` },
      { text: 'Not interested', callback_data: `n:${alert.actionTokens.dismissToken}` },
    ])
    inlineKeyboard.push([
      { text: 'Snooze 1d', callback_data: `s1:${alert.actionTokens.claimToken}` },
      { text: 'Snooze 3d', callback_data: `s3:${alert.actionTokens.claimToken}` },
      { text: 'Snooze 1w', callback_data: `s7:${alert.actionTokens.claimToken}` },
    ])
  }
  const text = buildMessageText({
    alert: { ...alert, kind, window, now },
    title,
    store,
    platform,
    priceLines,
    endAt,
    limit: image ? 1024 : 4096,
  })

  return {
    photo: image,
    text,
    parseMode: 'HTML',
    replyMarkup: { inline_keyboard: inlineKeyboard },
    buttonLabel: buttons[0].text,
    urlHost: getUrlHost(storeUrl || buttons[0].url),
  }
}

export async function sendPhotoOrText({ sendFn, chatId, payload }) {
  const common = {
    parse_mode: payload.parseMode || 'HTML',
    ...(payload.replyMarkup ? { reply_markup: payload.replyMarkup } : {}),
  }
  if (payload.photo) {
    const result = await sendFn(chatId, 'sendPhoto', {
      ...common,
      photo: payload.photo,
      caption: payload.text,
    })
    if (result.status !== 400) return result
  }
  return sendFn(chatId, 'sendMessage', {
    ...common,
    text: payload.text,
  })
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function createRateLimiter({
  perChatMs = 1100,
  minGlobalGapMs = 50,
  sleep = defaultSleep,
  now = () => Date.now(),
} = {}) {
  const lastByChat = new Map()
  let lastGlobal = 0

  return {
    async wait(chatId) {
      const key = String(chatId)
      const current = now()
      const chatLast = lastByChat.get(key) || 0
      const chatWait = chatLast > 0 ? Math.max(0, perChatMs - (current - chatLast)) : 0
      const globalWait = lastGlobal > 0 ? Math.max(0, minGlobalGapMs - (current - lastGlobal)) : 0
      const waitMs = Math.max(chatWait, globalWait)
      if (waitMs > 0) {
        await sleep(waitMs)
      }
      const sentAt = now()
      lastByChat.set(key, sentAt)
      lastGlobal = sentAt
      return waitMs
    },
  }
}

export const PERMANENT_400_PATTERNS = [
  'chat not found',
  'user is deactivated',
  'bot was blocked by the user',
  "bot can't initiate conversation",
]

export function isPermanentTelegram400(description = '') {
  const lower = String(description || '').toLowerCase()
  if (!lower) return false
  return PERMANENT_400_PATTERNS.some((pattern) => lower.includes(pattern))
}

function sanitizeTelegramReason(value) {
  return String(value || '')
    .replace(/bot\d+:[A-Za-z0-9_-]+/g, 'bot[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
}

export async function sendWithRetries({
  sendFn,
  chatId,
  payload,
  sleep = defaultSleep,
  on403,
  on400,
}) {
  const TEMP_RETRY_DELAYS_MS = [2000, 5000]
  let tempRetries = 0
  let rateLimitAttempts = 0
  let retried = false

  while (true) {
    try {
      const res = await sendFn(chatId, payload)

      if (res.status === 200 && res.ok !== false) {
        return { ok: true, status: 200, retried, givenUp: false }
      }

      if (res.status === 403) {
        if (on403) {
          try {
            await on403(chatId)
          } catch {
            return {
              ok: false,
              status: 403,
              retried,
              givenUp: true,
              reason: 'HTTP 403; connection deactivation failed',
            }
          }
        }
        return { ok: false, status: 403, retried, givenUp: true, reason: 'HTTP 403' }
      }

      if (res.status === 400) {
        const desc = sanitizeTelegramReason(res.description)
        const permanent = isPermanentTelegram400(desc)
        if (permanent && on400) {
          try {
            await on400(chatId, desc)
          } catch {
            return {
              ok: false,
              status: 400,
              retried,
              givenUp: true,
              reason: `HTTP 400 (${desc}); connection deactivation failed`,
            }
          }
        }
        return {
          ok: false,
          status: 400,
          retried,
          givenUp: true,
          permanent,
          reason: desc ? `HTTP 400: ${desc}` : 'HTTP 400',
        }
      }

      if (res.status === 429) {
        rateLimitAttempts++
        if (rateLimitAttempts >= 3) {
          return { ok: false, status: 429, retried, givenUp: true, reason: '429 max attempts reached' }
        }
        retried = true
        const retryAfterSec = Number(res.retryAfter)
        const waitSec = Number.isFinite(retryAfterSec) && retryAfterSec >= 0 ? retryAfterSec : 2
        await sleep((waitSec + 1) * 1000)
        continue
      }

      if (res.status >= 500) {
        if (tempRetries < TEMP_RETRY_DELAYS_MS.length) {
          retried = true
          await sleep(TEMP_RETRY_DELAYS_MS[tempRetries])
          tempRetries++
          continue
        }
        return { ok: false, status: res.status, retried, givenUp: true, reason: `HTTP ${res.status}` }
      }

      return { ok: false, status: res.status, retried, givenUp: true, reason: `HTTP ${res.status}` }
    } catch (err) {
      if (tempRetries < TEMP_RETRY_DELAYS_MS.length) {
        retried = true
        await sleep(TEMP_RETRY_DELAYS_MS[tempRetries])
        tempRetries++
        continue
      }
      return {
        ok: false,
        status: 0,
        retried,
        givenUp: true,
        reason: err?.message || 'Network error',
      }
    }
  }
}

export function selectBotTokenForUser(connection, { mainToken, devToken } = {}) {
  const bot = connection?.telegram_bot === 'dev' ? 'dev' : 'main'
  const token = bot === 'dev' ? (devToken || null) : (mainToken || null)
  return { bot, token }
}

export function filterConnectionsForMode(connections, { devOnly = false } = {}) {
  if (!Array.isArray(connections)) return []
  if (!devOnly) return connections
  return connections.filter((c) => c?.telegram_bot === 'dev')
}
