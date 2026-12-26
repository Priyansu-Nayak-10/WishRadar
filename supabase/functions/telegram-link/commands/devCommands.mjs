import { escapeTelegramHtml, truncateTelegramText } from '../../_shared/telegramPrefs.mjs'
import {
  buildDevConsoleMessage,
  buildDevHelpMessage,
  formatLiveJobStatusLine,
} from './messages.mjs'

export const DEV_HELP_TEXT = buildDevHelpMessage().text

function formatAge(iso, now = new Date()) {
  if (!iso) return 'never'
  const ms = now.getTime() - Date.parse(iso)
  if (!Number.isFinite(ms)) return 'unknown'
  const mins = Math.max(0, Math.floor(ms / 60000))
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  return hrs < 48 ? `${hrs}h ${mins % 60}m ago` : `${Math.floor(hrs / 24)}d ago`
}

export function formatAdminAlertSummary(settings) {
  if (!settings) return 'OFF (system warnings always ON)'
  const enabled = settings.enabled === true
  const mode = settings.mode || 'all'
  const digest = settings.digest_mode && settings.digest_mode !== 'off' ? settings.digest_mode : 'off'
  return enabled
    ? `ON (scope: ${mode}, digest: ${digest})`
    : `OFF (scope: ${mode}, digest: ${digest}; system warnings ON)`
}

export function renderDevAlertsMenu(settings = {}) {
  const enabled = settings?.enabled === true
  const mode = settings?.mode || 'all'
  const digest = settings?.digest_mode || 'off'
  const text = [
    '<b>Admin User-Facing Alerts</b>',
    `Status: ${enabled ? 'ON' : 'OFF'}`,
    `Free/deal scope: ${escapeTelegramHtml(mode)}`,
    `Digest: ${escapeTelegramHtml(digest)}`,
    '<i>System failure warnings always stay ON. /testfree and /testdeal always work.</i>',
  ].join('\n')

  return {
    text,
    parseMode: 'HTML',
    replyMarkup: {
      inline_keyboard: [
        [{ text: enabled ? 'User Alerts: ON (tap to turn OFF)' : 'User Alerts: OFF (tap to turn ON)', callback_data: 'da:en' }],
        [
          { text: `${mode === 'all' ? '✓ ' : ''}All`, callback_data: 'da:m:all' },
          { text: `${mode === 'wishlist' ? '✓ ' : ''}Wishlist`, callback_data: 'da:m:wishlist' },
          { text: `${mode === 'platform' ? '✓ ' : ''}Platform`, callback_data: 'da:m:platform' },
        ],
        [
          { text: `${digest === 'off' ? '✓ ' : ''}Digest Off`, callback_data: 'da:d:off' },
          { text: `${digest === 'daily' ? '✓ ' : ''}Daily`, callback_data: 'da:d:daily' },
          { text: `${digest === 'weekly' ? '✓ ' : ''}Weekly`, callback_data: 'da:d:weekly' },
        ],
        [{ text: 'Check On-Time Delivery', callback_data: 'dev:delivery' }],
      ],
    },
  }
}

export async function handleDevCommand({ text, chatId, displayName, store, now = new Date() }) {
  const cmdMatch = String(text || '').trim().match(/^\/([a-z0-9_]+)(?:@[\w]+)?(?:\s+(.*))?$/i)
  if (!cmdMatch) return buildDevHelpMessage()
  const cmd = cmdMatch[1].toLowerCase()

  if (cmd === 'start') {
    let statusLine = 'status unavailable'
    let alertsStatus = 'OFF (system warnings always ON)'
    try {
      const [jobs, alertSettings] = await Promise.all([
        store.getJobHealth(),
        store.getAdminAlertSettings ? store.getAdminAlertSettings(chatId) : Promise.resolve(null),
      ])
      statusLine = formatLiveJobStatusLine(jobs, now)
      alertsStatus = formatAdminAlertSummary(alertSettings)
    } catch {
      statusLine = 'status unavailable'
    }
    return buildDevConsoleMessage(statusLine, { name: displayName, alertsStatus })
  }

  if (cmd === 'help') {
    return buildDevHelpMessage()
  }

  if (cmd === 'alerts') {
    const settings = store.getAdminAlertSettings
      ? await store.getAdminAlertSettings(chatId)
      : { enabled: false, mode: 'all', digest_mode: 'off' }
    return renderDevAlertsMenu(settings || { enabled: false, mode: 'all', digest_mode: 'off' })
  }

  if (cmd === 'delivery') {
    const [jobs, errorCount24h, deliveryStats] = await Promise.all([
      store.getJobHealth(),
      store.getErrorCount24h(now),
      store.getDeliveryHealth ? store.getDeliveryHealth(now) : Promise.resolve(null),
    ])
    const lines = [
      '<b>On-Time Delivery Check</b>',
      `Overall: ${formatLiveJobStatusLine(jobs, now)}`,
      `Errors (24h): ${errorCount24h}`,
    ]
    if (deliveryStats) {
      lines.push(`Alerts sent (24h): ${deliveryStats.sent24h ?? 0}`)
      lines.push(`Last alert sent: ${escapeTelegramHtml(formatAge(deliveryStats.lastSentAt, now))}`)
    }
    for (const j of jobs || []) {
      const ageMs = now.getTime() - Date.parse(j.last_success_at || 0)
      const onTime = !j.failing_since && Number.isFinite(ageMs) && ageMs <= 2 * 3600 * 1000
      lines.push(`• <b>${escapeTelegramHtml(j.job_name)}</b>: ${onTime ? 'ON TIME' : j.failing_since ? 'FAILING' : 'LATE'} (${escapeTelegramHtml(formatAge(j.last_success_at, now))})`)
    }
    return { text: truncateTelegramText(lines.join('\n')), parseMode: 'HTML' }
  }

  if (cmd === 'status') {
    const [jobs, errorCount24h] = await Promise.all([
      store.getJobHealth(),
      store.getErrorCount24h(now),
    ])
    const okCount = jobs.filter((j) => !j.failing_since && now.getTime() - Date.parse(j.last_success_at || 0) <= 2 * 3600000).length
    const staleCount = jobs.filter((j) => !j.failing_since && now.getTime() - Date.parse(j.last_success_at || 0) > 2 * 3600000).length
    const failingCount = jobs.filter((j) => Boolean(j.failing_since)).length
    const lines = [
      '<b>System Health</b>',
      `Jobs: ${okCount} ok, ${staleCount} stale, ${failingCount} failing`,
      `Errors (24h): ${errorCount24h}`,
      `Main webhook secret configured: ${Boolean(store.hasMainSecret)}`,
      `Dev webhook secret configured: ${Boolean(store.hasDevSecret)}`,
    ]
    return { text: truncateTelegramText(lines.join('\n')), parseMode: 'HTML' }
  }

  if (cmd === 'testfree') {
    return {
      text: [
        '<b>[TEST] FREE NOW</b>',
        '<b>Sample Free Game</b>',
        'Epic Games Store - PC',
        'Normally ₹999, now FREE',
        '<i>Hardcoded test alert — no DB rows read or written.</i>',
      ].join('\n'),
      parseMode: 'HTML',
      replyMarkup: {
        inline_keyboard: [[{ text: 'Test button (inert)', callback_data: 'td:noop' }]],
      },
    }
  }

  if (cmd === 'testdeal') {
    return {
      text: [
        '<b>[TEST] PRICE DROP</b>',
        '<b>Sample Deal Game</b>',
        'Steam - PC',
        'Was ₹1,999, now ₹499 (-75%)',
        'Lowest ever',
        '<i>Hardcoded test alert — no DB rows read or written.</i>',
      ].join('\n'),
      parseMode: 'HTML',
      replyMarkup: {
        inline_keyboard: [[{ text: 'Test button (inert)', callback_data: 'td:noop' }]],
      },
    }
  }

  if (cmd === 'stats') {
    const stats = await store.getStats(now)
    const kindLines = Object.entries(stats.byKind || {})
      .map(([k, v]) => `  - ${escapeTelegramHtml(k)}: ${v}`)
    const lines = [
      '<b>WishRadar Stats</b>',
      `Users (profiles): ${stats.users}`,
      `Linked chats: ${stats.activeMain} main active, ${stats.activeDev} dev active (${stats.totalConnections} total)`,
      `Alerts sent (24h): ${stats.sent24h}`,
      `Alerts sent (7d): ${stats.sent7d}`,
      ...(kindLines.length ? ['By kind (7d):', ...kindLines] : []),
    ]
    return { text: truncateTelegramText(lines.join('\n')), parseMode: 'HTML' }
  }

  if (cmd === 'jobs') {
    const jobs = await store.getJobHealth()
    if (jobs.length === 0) {
      return { text: '<b>Job Health</b>\nNo jobs recorded.', parseMode: 'HTML' }
    }
    const lines = ['<b>Job Health</b>']
    for (const j of jobs) {
      const ageMs = now.getTime() - Date.parse(j.last_success_at || 0)
      const status = j.failing_since ? 'FAILING' : !Number.isFinite(ageMs) || ageMs > 2 * 3600000 ? 'STALE' : 'OK'
      lines.push(`• <b>${escapeTelegramHtml(j.job_name)}</b>: ${status} (${escapeTelegramHtml(formatAge(j.last_success_at, now))})`)
    }
    return { text: truncateTelegramText(lines.join('\n')), parseMode: 'HTML' }
  }

  if (cmd === 'logs') {
    const logs = await store.getRecentErrors(10)
    if (logs.length === 0) {
      return { text: '<b>Recent Errors</b>\nNo errors logged.', parseMode: 'HTML' }
    }
    const lines = ['<b>Recent Errors (last 10)</b>']
    for (const row of logs) {
      const age = formatAge(row.created_at, now)
      lines.push(`• [${escapeTelegramHtml(age)}] <b>${escapeTelegramHtml(row.job)}</b>: ${escapeTelegramHtml(String(row.message || '').slice(0, 180))}`)
    }
    return { text: truncateTelegramText(lines.join('\n')), parseMode: 'HTML' }
  }

  if (cmd === 'queue') {
    const preview = await store.previewQueue(now)
    const lines = [
      `<b>Next Alert Queue (DRY RUN)${preview.partial ? ' [partial]' : ''}</b>`,
      `Due free-game alerts: ${preview.totalDue}`,
      ...Object.entries(preview.byKind || {}).map(([k, v]) => `  - ${escapeTelegramHtml(k)}: ${v}`),
      `Deferred by quiet hours: ${preview.deferredByQuietHours}`,
      `Skipped by snooze: ${preview.skippedBySnooze}`,
      '<i>Note: preview covers free-game alerts only.</i>',
    ]
    if (preview.examples?.length) {
      lines.push('', 'Examples:')
      for (const ex of preview.examples.slice(0, 5)) {
        lines.push(`• ${escapeTelegramHtml(ex)}`)
      }
    }
    return { text: truncateTelegramText(lines.join('\n')), parseMode: 'HTML' }
  }

  return buildDevHelpMessage()
}

export async function handleDevCallback({ data, chatId, store }) {
  const str = String(data || '')
  if (!store?.getAdminAlertSettings || !store?.updateAdminAlertSettings) {
    return { answerText: 'Settings unavailable' }
  }

  const current = (await store.getAdminAlertSettings(chatId)) || {
    enabled: false,
    mode: 'all',
    digest_mode: 'off',
  }

  if (str === 'da:en') {
    const next = await store.updateAdminAlertSettings(chatId, { enabled: current.enabled !== true })
    return {
      answerText: next?.enabled ? 'Admin user alerts ON' : 'Admin user alerts OFF',
      edit: renderDevAlertsMenu(next || { ...current, enabled: current.enabled !== true }),
    }
  }

  const modeMatch = str.match(/^da:m:(all|wishlist|platform)$/)
  if (modeMatch) {
    const next = await store.updateAdminAlertSettings(chatId, { mode: modeMatch[1] })
    return {
      answerText: `Scope: ${modeMatch[1]}`,
      edit: renderDevAlertsMenu(next || { ...current, mode: modeMatch[1] }),
    }
  }

  const digestMatch = str.match(/^da:d:(off|daily|weekly)$/)
  if (digestMatch) {
    const next = await store.updateAdminAlertSettings(chatId, { digest_mode: digestMatch[1] })
    return {
      answerText: `Digest: ${digestMatch[1]}`,
      edit: renderDevAlertsMenu(next || { ...current, digest_mode: digestMatch[1] }),
    }
  }

  return { answerText: 'Unknown option' }
}
