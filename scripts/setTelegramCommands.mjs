import { pathToFileURL } from 'node:url'

export const USER_COMMANDS = [
  { command: 'start', description: 'Connect or welcome back' },
  { command: 'deals', description: 'Latest top game deals' },
  { command: 'free', description: 'Current free games' },
  { command: 'search', description: 'Search games & add to wishlist' },
  { command: 'wishlist', description: 'Your wishlisted games' },
  { command: 'library', description: 'Your claimed library' },
  { command: 'alerts', description: 'Toggle alert preferences' },
  { command: 'quiet', description: 'Configure quiet hours & timezone' },
  { command: 'digest', description: 'Configure daily/weekly digest' },
  { command: 'status', description: 'Account & alert settings' },
  { command: 'stop', description: 'Pause alerts for this chat' },
  { command: 'help', description: 'Show available commands' },
]

export const DEV_COMMANDS = [
  { command: 'start', description: 'Open developer console' },
  { command: 'status', description: 'System health & webhook status' },
  { command: 'delivery', description: 'Check on-time alert delivery' },
  { command: 'alerts', description: 'Toggle admin user-facing alerts' },
  { command: 'testfree', description: 'Send [TEST] free game alert' },
  { command: 'testdeal', description: 'Send [TEST] deal alert' },
  { command: 'stats', description: 'Users, chats & alert counts' },
  { command: 'jobs', description: 'Job health & age' },
  { command: 'logs', description: 'Last 10 error_log entries' },
  { command: 'queue', description: 'Dry-run preview of next alerts' },
  { command: 'help', description: 'Show developer commands' },
]

export function buildSetMyCommandsPayloads({ adminChatId } = {}) {
  const devBody = { commands: DEV_COMMANDS }
  if (adminChatId && String(adminChatId).trim()) {
    devBody.scope = { type: 'chat', chat_id: String(adminChatId).trim() }
  }
  return {
    main: { commands: USER_COMMANDS },
    devClearDefault: { commands: [] },
    dev: devBody,
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run') || process.env.DRY_RUN === '1'
  const payloads = buildSetMyCommandsPayloads({
    adminChatId: process.env.ADMIN_TELEGRAM_CHAT_ID,
  })

  if (dryRun) {
    console.log('[DRY_RUN] setMyCommands payloads (no secrets, no network calls):')
    console.log(JSON.stringify(payloads, null, 2))
    return
  }

  const targets = [
    { name: 'main', token: process.env.TELEGRAM_BOT_TOKEN, body: payloads.main },
    { name: 'dev-clear-default', token: process.env.TELEGRAM_DEV_BOT_TOKEN, body: payloads.devClearDefault },
    { name: 'dev', token: process.env.TELEGRAM_DEV_BOT_TOKEN, body: payloads.dev },
  ]

  for (const target of targets) {
    if (!target.token) {
      console.warn(`[WARN] Skipping ${target.name}: token env var missing`)
      continue
    }
    const res = await fetch(`https://api.telegram.org/bot${target.token}/setMyCommands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(target.body),
      signal: AbortSignal.timeout(15000),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data?.ok === false) {
      throw new Error(`setMyCommands failed for ${target.name} (${res.status})`)
    }
    console.log(`setMyCommands OK for ${target.name}`)
  }
}

const isMainModule =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href

if (isMainModule) {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
