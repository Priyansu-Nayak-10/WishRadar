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

export async function handleDevCommand({ text, store, now = new Date() }) {
  const cmdMatch = String(text || '').trim().match(/^\/([a-z0-9_]+)(?:@[\w]+)?(?:\s+(.*))?$/i)
  if (!cmdMatch) return buildDevHelpMessage()
  const cmd = cmdMatch[1].toLowerCase()

  if (cmd === 'start') {
    let statusLine = 'status unavailable'
    try {
      const jobs = await store.getJobHealth()
      statusLine = formatLiveJobStatusLine(jobs, now)
    } catch {
      statusLine = 'status unavailable'
    }
    return buildDevConsoleMessage(statusLine)
  }

  if (cmd === 'help') {
    return buildDevHelpMessage()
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
