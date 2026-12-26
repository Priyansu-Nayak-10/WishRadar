import { escapeTelegramHtml } from '../../_shared/telegramPrefs.mjs'

export const CONNECT_ACCOUNT_URL = 'https://wishradar.vercel.app/account'

export const CONNECT_BUTTON_ROW = [
  { text: 'Connect Website Account', url: CONNECT_ACCOUNT_URL },
]

export function buildUserWelcomeMessage() {
  return {
    text: [
      '🎮 <b>Welcome to WishRadar!</b>',
      'Your personal gaming deals assistant. I watch the stores so you don\'t have to.',
      '',
      '🆓 Free game alerts',
      '🔥 Deals and discounts',
      '💝 Wishlist tracking',
      '📚 Your game library',
      '📉 Price-drop notifications',
      '',
      'Connect your website account and I\'ll keep an eye on your wishlist.',
      'Use the <b>Menu</b> button in the bottom-left or send /help.',
    ].join('\n'),
    parseMode: 'HTML',
    replyMarkup: { inline_keyboard: [CONNECT_BUTTON_ROW] },
  }
}

export function buildUserConnectedMessage(name) {
  const safeName = escapeTelegramHtml(String(name || 'there').trim() || 'there')
  return {
    text: [
      '✅ <b>Account connected!</b>',
      `Hi ${safeName}, your WishRadar account is linked.`,
      '',
      'You\'ll receive alerts here for free games, top deals, and wishlist price drops.',
      '',
      'Use the <b>Menu</b> button in the bottom-left to browse commands, or send /help anytime.',
    ].join('\n'),
    parseMode: 'HTML',
  }
}

export function buildUserWelcomeBackMessage(name) {
  const safeName = escapeTelegramHtml(String(name || 'there').trim() || 'there')
  return {
    text: [
      `👋 <b>Welcome back, ${safeName}!</b>`,
      'You\'re connected and alerts are on.',
      'Use the <b>Menu</b> button in the bottom-left or send /help for all commands.',
    ].join('\n'),
    parseMode: 'HTML',
    replyMarkup: {
      inline_keyboard: [[
        { text: 'Free games', callback_data: 'cmd:free' },
        { text: 'Deals', callback_data: 'cmd:deals' },
        { text: 'Alerts', callback_data: 'cmd:alerts' },
      ]],
    },
  }
}

export function buildUserPausedMessage() {
  return {
    text: 'Alerts are paused for this chat. Open WishRadar, choose Account, and select Reconnect Telegram to turn them back on.',
    parseMode: 'HTML',
    replyMarkup: { inline_keyboard: [CONNECT_BUTTON_ROW] },
  }
}

export function buildUserLinkFailedMessage() {
  return {
    text: [
      '⚠️ <b>That link didn\'t work</b>',
      'It may have expired. Tap below to get a fresh one.',
    ].join('\n'),
    parseMode: 'HTML',
    replyMarkup: { inline_keyboard: [CONNECT_BUTTON_ROW] },
  }
}

export function buildConnectRequiredMessage() {
  return {
    text: 'Connect your WishRadar website account first to use personal commands.',
    parseMode: 'HTML',
    replyMarkup: { inline_keyboard: [CONNECT_BUTTON_ROW] },
  }
}

export function buildUserHelpMessage({ linked = false } = {}) {
  const lines = [
    '<b>WishRadar Commands</b>',
    '',
    '<b>Browse:</b> /deals · /free · /search &lt;query&gt;',
    '<b>Yours:</b> /wishlist · /library',
    '<b>Settings:</b> /alerts · /quiet · /digest',
    '<b>Account:</b> /status · /stop',
  ]
  return {
    text: lines.join('\n'),
    parseMode: 'HTML',
    ...(linked ? {} : { replyMarkup: { inline_keyboard: [CONNECT_BUTTON_ROW] } }),
  }
}

export function buildAdminConnectPromptMessage() {
  return {
    text: [
      '🔐 <b>Admin bot not linked yet</b>',
      'Connect your account from WishRadar Account settings first.',
    ].join('\n'),
    parseMode: 'HTML',
    replyMarkup: { inline_keyboard: [CONNECT_BUTTON_ROW] },
  }
}

export function formatLiveJobStatusLine(jobs = [], now = new Date()) {
  if (!Array.isArray(jobs)) return 'status unavailable'
  if (jobs.length === 0) return '🟢 all jobs healthy'

  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  let latestSuccessMs = 0

  for (const job of jobs) {
    if (job?.failing_since) {
      return `🔴 ${escapeTelegramHtml(job.job_name || 'unknown')} (failing)`
    }
    const lastMs = job?.last_success_at ? Date.parse(job.last_success_at) : NaN
    if (!Number.isFinite(lastMs) || nowMs - lastMs > 2 * 3600 * 1000) {
      return `🔴 ${escapeTelegramHtml(job?.job_name || 'unknown')} (stale)`
    }
    if (lastMs > latestSuccessMs) latestSuccessMs = lastMs
  }

  const ageMins = Math.max(0, Math.floor((nowMs - latestSuccessMs) / 60000))
  const ageLabel = ageMins < 60 ? `${ageMins}m ago` : `${Math.floor(ageMins / 60)}h ago`
  return `🟢 all jobs healthy (${ageLabel})`
}

export function buildDevConsoleMessage(
  statusLine = 'status unavailable',
  { name, alertsStatus, connectedNow = false } = {}
) {
  const safeName = escapeTelegramHtml(String(name || 'there').trim() || 'there')
  const header = connectedNow
    ? `✅ <b>Admin Console Connected!</b>\nHi ${safeName}, your admin account is linked to the developer bot.`
    : `🛠️ <b>WishRadar Developer Console</b>\nHi ${safeName}, private admin control centre.`
  const alertLine = alertsStatus
    ? `<b>User alerts:</b> ${escapeTelegramHtml(alertsStatus)}`
    : '<b>User alerts:</b> OFF (system warnings always ON)'

  return {
    text: [
      header,
      '',
      '• Alert testing (/testfree, /testdeal)',
      '• Health checks (/status, /delivery)',
      '• Cron job monitoring (/jobs)',
      '• Logs and alert queue (/logs, /queue)',
      '• Toggle admin alerts (/alerts)',
      '',
      `<b>Status:</b> ${statusLine}`,
      alertLine,
      'Use the <b>Menu</b> button in the bottom-left or send /help.',
    ].join('\n'),
    parseMode: 'HTML',
    replyMarkup: {
      inline_keyboard: [[
        { text: 'Status', callback_data: 'dev:status' },
        { text: 'Jobs', callback_data: 'dev:jobs' },
        { text: 'Delivery', callback_data: 'dev:delivery' },
        { text: 'Logs', callback_data: 'dev:logs' },
      ]],
    },
  }
}

export function buildAdminConnectedMessage({ name, statusLine, alertsStatus } = {}) {
  return buildDevConsoleMessage(statusLine, { name, alertsStatus, connectedNow: true })
}

export function buildDevHelpMessage() {
  return {
    text: [
      '<b>Developer Console Commands</b>',
      '',
      '<b>Health:</b> /status · /delivery · /jobs · /logs',
      '<b>Analytics:</b> /stats · /queue',
      '<b>Admin Alerts:</b> /alerts',
      '<b>Testing:</b> /testfree · /testdeal',
    ].join('\n'),
    parseMode: 'HTML',
  }
}
