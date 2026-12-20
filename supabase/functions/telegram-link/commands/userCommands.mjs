import {
  escapeTelegramHtml,
  isValidTimeZone,
  paginateItems,
  truncateTelegramText,
} from '../../_shared/telegramPrefs.mjs'
import {
  buildConnectRequiredMessage,
  buildUserHelpMessage,
} from './messages.mjs'

export const USER_CONNECT_FIRST_TEXT = buildConnectRequiredMessage().text
export const USER_HELP_TEXT = buildUserHelpMessage({ linked: true }).text

function formatRemaining(endAt, now = new Date()) {
  if (!endAt) return ''
  const diffMs = Date.parse(endAt) - now.getTime()
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Ending soon'
  const hrs = Math.ceil(diffMs / 3600000)
  if (hrs < 24) return `${hrs}h left`
  const days = Math.floor(hrs / 24)
  const rem = hrs % 24
  return rem ? `${days}d ${rem}h left` : `${days}d left`
}

function buildPagerRow(prefix, page, totalPages) {
  if (totalPages <= 1) return []
  const row = []
  if (page > 1) row.push({ text: '◀ Prev', callback_data: `${prefix}:${page - 1}` })
  row.push({ text: `${page}/${totalPages}`, callback_data: `${prefix}:${page}` })
  if (page < totalPages) row.push({ text: 'Next ▶', callback_data: `${prefix}:${page + 1}` })
  return [row]
}

export function renderStatusMessage({ email, connection, settings }) {
  const s = settings || {}
  const tz = s.timezone || 'Asia/Kolkata'
  const quietText = s.quiet_enabled && s.quiet_start && s.quiet_end
    ? `On (${String(s.quiet_start).slice(0, 5)}–${String(s.quiet_end).slice(0, 5)})`
    : 'Off'
  const digestText = !s.digest_mode || s.digest_mode === 'off'
    ? 'Off'
    : `${s.digest_mode} at ${String(s.digest_hour ?? 9).padStart(2, '0')}:00`
  const lines = [
    '<b>WishRadar Account Status</b>',
    `Account: ${escapeTelegramHtml(email || 'Connected user')}`,
    `Link: ${connection?.active ? 'Active' : 'Paused'}`,
    `Alerts: ${s.enabled === false ? 'Paused' : `On (${escapeTelegramHtml(s.mode || 'all')}, ${escapeTelegramHtml(s.alert_sensitivity || 'good')})`}`,
    `Ending reminder: ${Number(s.ending_hours || 6)}h before expiry`,
    `Quiet hours: ${escapeTelegramHtml(quietText)}`,
    `Digest: ${escapeTelegramHtml(digestText)}`,
    `Timezone: ${escapeTelegramHtml(tz)}`,
  ]
  return truncateTelegramText(lines.join('\n'))
}

export function renderPagedGamesList({ title, items, page, prefix, formatter }) {
  const paged = paginateItems(items, page, 5)
  if (paged.totalItems === 0) {
    return {
      text: `<b>${escapeTelegramHtml(title)}</b>\nNothing here yet.`,
      replyMarkup: { inline_keyboard: [] },
    }
  }
  const lines = [`<b>${escapeTelegramHtml(title)}</b> (${paged.totalItems})`, '']
  paged.items.forEach((item, idx) => {
    const num = (paged.page - 1) * 5 + idx + 1
    lines.push(`${num}. ${formatter(item)}`)
  })
  return {
    text: truncateTelegramText(lines.join('\n')),
    replyMarkup: { inline_keyboard: buildPagerRow(prefix, paged.page, paged.totalPages) },
  }
}

export function renderAlertsMenu(settings = {}) {
  const enabled = settings.enabled !== false
  const mode = settings.mode || 'all'
  const sensitivity = settings.alert_sensitivity || 'good'
  const endingHours = Number(settings.ending_hours || 6)
  const text = [
    '<b>Alert Preferences</b>',
    `Status: ${enabled ? 'ON' : 'OFF'}`,
    `Free games scope: ${escapeTelegramHtml(mode)}`,
    `Wishlist sensitivity: ${escapeTelegramHtml(sensitivity)}`,
    `Ending reminder: ${endingHours}h`,
  ].join('\n')
  const inline_keyboard = [
    [{ text: enabled ? 'Alerts: ON (tap to pause)' : 'Alerts: OFF (tap to enable)', callback_data: 'al:en' }],
    [
      { text: `${mode === 'all' ? '✓ ' : ''}All`, callback_data: 'al:m:all' },
      { text: `${mode === 'wishlist' ? '✓ ' : ''}Wishlist`, callback_data: 'al:m:wishlist' },
      { text: `${mode === 'platform' ? '✓ ' : ''}Platform`, callback_data: 'al:m:platform' },
    ],
    [
      { text: `${sensitivity === 'any' ? '✓ ' : ''}Any 25%+`, callback_data: 'al:s:any' },
      { text: `${sensitivity === 'good' ? '✓ ' : ''}Good`, callback_data: 'al:s:good' },
      { text: `${sensitivity === 'great' ? '✓ ' : ''}Great`, callback_data: 'al:s:great' },
    ],
    [1, 3, 6, 12, 24].map((h) => ({
      text: `${endingHours === h ? '✓ ' : ''}${h}h`,
      callback_data: `al:eh:${h}`,
    })),
  ]
  return { text, replyMarkup: { inline_keyboard } }
}

export function renderQuietMenu(settings = {}) {
  const enabled = Boolean(settings.quiet_enabled)
  const start = settings.quiet_start ? String(settings.quiet_start).slice(0, 5) : ''
  const end = settings.quiet_end ? String(settings.quiet_end).slice(0, 5) : ''
  const windowText = start && end ? `${start} – ${end}` : 'Not set'
  const tz = settings.timezone || 'Asia/Kolkata'
  const text = [
    '<b>Quiet Hours</b>',
    `Status: ${enabled ? 'ON' : 'OFF'}`,
    `Window: ${escapeTelegramHtml(windowText)}`,
    `Timezone: ${escapeTelegramHtml(tz)}`,
    '<i>Tip: send /quiet America/New_York to set any IANA timezone.</i>',
  ].join('\n')
  const inline_keyboard = [
    [{ text: enabled ? 'Quiet Hours: ON (tap to turn OFF)' : 'Quiet Hours: OFF (tap to turn ON)', callback_data: 'qh:tog' }],
    [
      { text: `${start === '22:00' ? '✓ ' : ''}22:00–07:00`, callback_data: 'qh:p:22-07' },
      { text: `${start === '23:00' ? '✓ ' : ''}23:00–07:00`, callback_data: 'qh:p:23-07' },
      { text: `${start === '00:00' ? '✓ ' : ''}00:00–08:00`, callback_data: 'qh:p:00-08' },
    ],
    [
      { text: `${tz === 'Asia/Kolkata' ? '✓ ' : ''}IST`, callback_data: 'qh:tz:Asia/Kolkata' },
      { text: `${tz === 'UTC' ? '✓ ' : ''}UTC`, callback_data: 'qh:tz:UTC' },
      { text: `${tz === 'Europe/London' ? '✓ ' : ''}London`, callback_data: 'qh:tz:Europe/London' },
    ],
    [
      { text: `${tz === 'America/New_York' ? '✓ ' : ''}New York`, callback_data: 'qh:tz:America/New_York' },
      { text: 'Send city/zone', callback_data: 'qh:tz:ask' },
    ],
  ]
  return { text, replyMarkup: { inline_keyboard } }
}

export function renderDigestMenu(settings = {}) {
  const mode = settings.digest_mode || 'off'
  const hour = Number(settings.digest_hour ?? 9)
  const text = [
    '<b>Digest Summary</b>',
    `Mode: ${escapeTelegramHtml(mode)}`,
    `Send hour: ${String(hour).padStart(2, '0')}:00 (${escapeTelegramHtml(settings.timezone || 'Asia/Kolkata')})`,
  ].join('\n')
  const inline_keyboard = [
    [
      { text: `${mode === 'off' ? '✓ ' : ''}Off`, callback_data: 'dg:m:off' },
      { text: `${mode === 'daily' ? '✓ ' : ''}Daily`, callback_data: 'dg:m:daily' },
      { text: `${mode === 'weekly' ? '✓ ' : ''}Weekly`, callback_data: 'dg:m:weekly' },
    ],
    [8, 9, 12, 18, 20].map((h) => ({
      text: `${hour === h ? '✓ ' : ''}${String(h).padStart(2, '0')}:00`,
      callback_data: `dg:h:${h}`,
    })),
  ]
  return { text, replyMarkup: { inline_keyboard } }
}

export function renderSearchResults(query, results = []) {
  const top = results.slice(0, 5)
  if (top.length === 0) {
    return {
      text: `<b>Search: ${escapeTelegramHtml(query)}</b>\nNo matching games found.`,
      replyMarkup: { inline_keyboard: [] },
    }
  }
  const lines = [`<b>Search: ${escapeTelegramHtml(query)}</b>`, '']
  const inline_keyboard = []
  top.forEach((item, idx) => {
    const price = item.price != null ? ` · ₹${Math.round(Number(item.price))}` : ''
    const cut = item.cut ? ` (-${Math.round(Number(item.cut))}%)` : ''
    lines.push(`${idx + 1}. <b>${escapeTelegramHtml(item.title)}</b>${escapeTelegramHtml(price + cut)}`)
    const id = String(item.itadId || item.id || '').slice(0, 40)
    if (id && /^[A-Za-z0-9_-]{1,40}$/.test(id)) {
      inline_keyboard.push([{
        text: `+ Wishlist: ${String(item.title).slice(0, 28)}`,
        callback_data: `aw:${id}`,
      }])
    }
  })
  return {
    text: truncateTelegramText(lines.join('\n')),
    replyMarkup: { inline_keyboard },
  }
}

export async function handleUserCommand({ text, chatId, store, now = new Date() }) {
  const cmdMatch = String(text || '').trim().match(/^\/([a-z0-9_]+)(?:@[\w]+)?(?:\s+(.*))?$/i)
  if (!cmdMatch) {
    return { text: 'Not sure what you meant — send /help to see available commands.', parseMode: 'HTML' }
  }
  const cmd = cmdMatch[1].toLowerCase()
  const arg = (cmdMatch[2] || '').trim()

  const publicCmds = new Set(['deals', 'free', 'search'])
  const personalCmds = new Set(['status', 'wishlist', 'library', 'alerts', 'quiet', 'digest'])
  const conn = await store.getConnectionByChat(chatId, 'main')

  if (cmd === 'help') {
    return buildUserHelpMessage({ linked: Boolean(conn && conn.active !== false) })
  }

  if (!publicCmds.has(cmd) && !personalCmds.has(cmd)) {
    return buildUserHelpMessage({ linked: Boolean(conn && conn.active !== false) })
  }

  if (cmd === 'free') {
    const games = await store.getActiveFreeGames(now)
    const rendered = renderPagedGamesList({
      title: 'Free Games Now',
      items: games,
      page: 1,
      prefix: 'f:p',
      formatter: (g) => {
        const left = formatRemaining(g.end_at, now)
        const suffix = left ? ` (${escapeTelegramHtml(left)})` : ''
        return `<b>${escapeTelegramHtml(g.title)}</b>${suffix}`
      },
    })
    return { ...rendered, parseMode: 'HTML' }
  }

  if (cmd === 'deals') {
    const deals = await store.getTopDeals()
    const rendered = renderPagedGamesList({
      title: 'Top Deals',
      items: deals,
      page: 1,
      prefix: 'd:p',
      formatter: (d) =>
        `<b>${escapeTelegramHtml(d.title)}</b> — ₹${Math.round(Number(d.price || 0))} (-${Math.round(Number(d.cut || 0))}%)`,
    })
    return { ...rendered, parseMode: 'HTML' }
  }

  if (cmd === 'search') {
    if (!arg) {
      return { text: 'Usage: /search &lt;game name&gt;', parseMode: 'HTML' }
    }
    const results = await store.searchGames(arg)
    const rendered = renderSearchResults(arg, results)
    return { ...rendered, parseMode: 'HTML' }
  }

  if (!conn) {
    return buildConnectRequiredMessage()
  }
  const userId = conn.user_id

  if (cmd === 'status') {
    const [email, settings] = await Promise.all([
      store.getUserEmail(userId),
      store.getSettings(userId),
    ])
    return { text: renderStatusMessage({ email, connection: conn, settings }), parseMode: 'HTML' }
  }

  if (cmd === 'wishlist' || cmd === 'library') {
    const listType = cmd
    const rows = await store.getSavedGames(userId, listType)
    const rendered = renderPagedGamesList({
      title: cmd === 'wishlist' ? 'Your Wishlist' : 'Your Library',
      items: rows,
      page: 1,
      prefix: cmd === 'wishlist' ? 'w:p' : 'l:p',
      formatter: (g) => {
        const plat = g.platform ? ` (${escapeTelegramHtml(g.platform)})` : ''
        return `<b>${escapeTelegramHtml(g.title)}</b>${plat}`
      },
    })
    return { ...rendered, parseMode: 'HTML' }
  }

  if (cmd === 'alerts') {
    const settings = await store.getSettings(userId)
    const rendered = renderAlertsMenu(settings)
    return { ...rendered, parseMode: 'HTML' }
  }

  if (cmd === 'quiet') {
    if (arg) {
      if (!isValidTimeZone(arg)) {
        return {
          text: 'Invalid timezone. Example: <code>/quiet Asia/Kolkata</code> or <code>/quiet America/New_York</code>.',
          parseMode: 'HTML',
        }
      }
      const updated = await store.upsertSettings(userId, { timezone: arg.trim() })
      const rendered = renderQuietMenu(updated)
      return { ...rendered, parseMode: 'HTML' }
    }
    const settings = await store.getSettings(userId)
    const rendered = renderQuietMenu(settings)
    return { ...rendered, parseMode: 'HTML' }
  }

  if (cmd === 'digest') {
    const settings = await store.getSettings(userId)
    const rendered = renderDigestMenu(settings)
    return { ...rendered, parseMode: 'HTML' }
  }

  return buildUserHelpMessage({ linked: Boolean(conn && conn.active !== false) })
}

export async function handleUserCallback({ data, chatId, store, now = new Date() }) {
  if (typeof data !== 'string') return null

  if (data === 'cmd:free' || data === 'cmd:deals' || data === 'cmd:alerts') {
    const cmdText = `/${data.slice(4)}`
    const reply = await handleUserCommand({ text: cmdText, chatId, store, now })
    return reply ? { answerText: '', send: reply } : { answerText: '' }
  }

  // Snooze buttons on free-game alerts: s1:<token>, s3:<token>, s7:<token>
  const snoozeMatch = data.match(/^s(1|3|7):([A-Za-z0-9_-]{16,48})$/)
  if (snoozeMatch) {
    const days = Number(snoozeMatch[1])
    const token = snoozeMatch[2]
    const actionRow = await store.lookupAlertAction(token)
    if (!actionRow) {
      return { answerText: 'This button has expired or is no longer valid.' }
    }
    const conn = await store.getConnectionByChat(chatId, 'main')
    if (!conn || conn.user_id !== actionRow.user_id) {
      return { answerText: '' }
    }
    const until = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString()
    await store.upsertSnooze({
      userId: conn.user_id,
      gameKey: actionRow.game_key,
      snoozedUntil: until,
    })
    return {
      answerText: `Snoozed for ${days} ${days === 1 ? 'day' : 'days'}`,
      appendStatusLine: `Snoozed for ${days} ${days === 1 ? 'day' : 'days'}`,
      keepExistingButtons: true,
    }
  }

  const publicPageMatch = data.match(/^(f|d):p:(\d{1,4})$/)
  if (publicPageMatch) {
    const [, kind, pageStr] = publicPageMatch
    const page = Number(pageStr)
    if (kind === 'f') {
      const games = await store.getActiveFreeGames(now)
      const rendered = renderPagedGamesList({
        title: 'Free Games Now',
        items: games,
        page,
        prefix: 'f:p',
        formatter: (g) => {
          const left = formatRemaining(g.end_at, now)
          return `<b>${escapeTelegramHtml(g.title)}</b>${left ? ` (${escapeTelegramHtml(left)})` : ''}`
        },
      })
      return { answerText: '', edit: { ...rendered, parseMode: 'HTML' } }
    }
    const deals = await store.getTopDeals()
    const rendered = renderPagedGamesList({
      title: 'Top Deals',
      items: deals,
      page,
      prefix: 'd:p',
      formatter: (d) =>
        `<b>${escapeTelegramHtml(d.title)}</b> — ₹${Math.round(Number(d.price || 0))} (-${Math.round(Number(d.cut || 0))}%)`,
    })
    return { answerText: '', edit: { ...rendered, parseMode: 'HTML' } }
  }

  const conn = await store.getConnectionByChat(chatId, 'main')
  if (!conn) {
    return { answerText: 'Please connect your WishRadar account first.' }
  }
  const userId = conn.user_id

  const pageMatch = data.match(/^(w|l):p:(\d{1,4})$/)
  if (pageMatch) {
    const [, kind, pageStr] = pageMatch
    const page = Number(pageStr)
    const listType = kind === 'w' ? 'wishlist' : 'library'
    const rows = await store.getSavedGames(userId, listType)
    const rendered = renderPagedGamesList({
      title: kind === 'w' ? 'Your Wishlist' : 'Your Library',
      items: rows,
      page,
      prefix: `${kind}:p`,
      formatter: (g) =>
        `<b>${escapeTelegramHtml(g.title)}</b>${g.platform ? ` (${escapeTelegramHtml(g.platform)})` : ''}`,
    })
    return { answerText: '', edit: { ...rendered, parseMode: 'HTML' } }
  }

  const addWishMatch = data.match(/^aw:([A-Za-z0-9_-]{1,40})$/)
  if (addWishMatch) {
    const game = await store.findGameById(addWishMatch[1])
    if (!game) {
      return { answerText: 'Game details unavailable; try searching again.' }
    }
    const added = await store.addToWishlist(userId, game)
    if (added?.alreadyInLibrary) {
      return { answerText: 'Already in your Library' }
    }
    return { answerText: `Added "${String(game.title).slice(0, 40)}" to Wishlist` }
  }

  if (data.startsWith('al:')) {
    const current = (await store.getSettings(userId)) || {}
    let patch = null
    if (data === 'al:en') patch = { enabled: current.enabled === false }
    else if (/^al:m:(all|wishlist|platform)$/.test(data)) patch = { mode: data.split(':')[2] }
    else if (/^al:s:(any|good|great)$/.test(data)) patch = { alert_sensitivity: data.split(':')[2] }
    else if (/^al:eh:(1|3|6|12|24)$/.test(data)) patch = { ending_hours: Number(data.split(':')[2]) }
    if (!patch) return { answerText: 'Invalid option.' }
    const updated = await store.upsertSettings(userId, patch)
    return { answerText: 'Updated', edit: { ...renderAlertsMenu(updated), parseMode: 'HTML' } }
  }

  if (data.startsWith('qh:')) {
    if (data === 'qh:tz:ask') {
      return {
        answerText: 'Send /quiet <Timezone> e.g. /quiet America/New_York',
      }
    }
    const current = (await store.getSettings(userId)) || {}
    let patch = null
    if (data === 'qh:tog') {
      const nextEnabled = !current.quiet_enabled
      patch = nextEnabled
        ? {
            quiet_enabled: true,
            quiet_start: current.quiet_start || '23:00',
            quiet_end: current.quiet_end || '07:00',
          }
        : { quiet_enabled: false }
    }
    else if (data === 'qh:p:22-07') patch = { quiet_enabled: true, quiet_start: '22:00', quiet_end: '07:00' }
    else if (data === 'qh:p:23-07') patch = { quiet_enabled: true, quiet_start: '23:00', quiet_end: '07:00' }
    else if (data === 'qh:p:00-08') patch = { quiet_enabled: true, quiet_start: '00:00', quiet_end: '08:00' }
    else if (data.startsWith('qh:tz:')) {
      const tz = data.slice(6)
      if (!isValidTimeZone(tz)) return { answerText: 'Invalid timezone.' }
      patch = { timezone: tz }
    }
    if (!patch) return { answerText: 'Invalid option.' }
    const updated = await store.upsertSettings(userId, patch)
    return { answerText: 'Updated', edit: { ...renderQuietMenu(updated), parseMode: 'HTML' } }
  }

  if (data.startsWith('dg:')) {
    let patch = null
    if (/^dg:m:(off|daily|weekly)$/.test(data)) patch = { digest_mode: data.split(':')[2] }
    else if (/^dg:h:(8|9|12|18|20)$/.test(data)) patch = { digest_hour: Number(data.split(':')[2]) }
    if (!patch) return { answerText: 'Invalid option.' }
    const updated = await store.upsertSettings(userId, patch)
    return { answerText: 'Updated', edit: { ...renderDigestMenu(updated), parseMode: 'HTML' } }
  }

  return null
}
