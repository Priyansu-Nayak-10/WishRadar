import { pathToFileURL } from 'node:url'

export const ALLOWED_UPDATES = ['message', 'callback_query']

export function resolveWebhookUrl({ supabaseUrl, projectRef } = {}) {
  const base = supabaseUrl
    ? String(supabaseUrl).trim().replace(/\/+$/, '')
    : projectRef
      ? `https://${String(projectRef).trim()}.supabase.co`
      : ''
  return base ? `${base}/functions/v1/telegram-link` : ''
}

export function validateWebhookConfig({
  mainToken,
  mainSecret,
  devToken,
  devSecret,
  mainUsername,
  devUsername,
} = {}) {
  const errors = []
  const warnings = []

  const mToken = typeof mainToken === 'string' ? mainToken.trim() : ''
  const mSecret = typeof mainSecret === 'string' ? mainSecret.trim() : ''
  const dToken = typeof devToken === 'string' ? devToken.trim() : ''
  const dSecret = typeof devSecret === 'string' ? devSecret.trim() : ''

  if (!mToken) errors.push('TELEGRAM_BOT_TOKEN is missing.')
  if (!mSecret) errors.push('TELEGRAM_WEBHOOK_SECRET is missing.')
  if (mToken && dToken && mToken === dToken) {
    errors.push('TELEGRAM_BOT_TOKEN and TELEGRAM_DEV_BOT_TOKEN must be distinct.')
  }
  if (mSecret && dSecret && mSecret === dSecret) {
    errors.push('TELEGRAM_WEBHOOK_SECRET and TELEGRAM_DEV_WEBHOOK_SECRET must be distinct.')
  }
  if ((dToken && !dSecret) || (!dToken && dSecret)) {
    warnings.push('Dev bot config is partial: set both TELEGRAM_DEV_BOT_TOKEN and TELEGRAM_DEV_WEBHOOK_SECRET.')
  }

  const normMain = typeof mainUsername === 'string' ? mainUsername.trim().replace(/^@+/, '').toLowerCase() : ''
  const normDev = typeof devUsername === 'string' ? devUsername.trim().replace(/^@+/, '').toLowerCase() : 'wishradar_dev_bot'
  if (normMain && (normMain === normDev || normMain === 'wishradar_dev_bot')) {
    errors.push('Main bot username points to the dev bot.')
  }

  return { ok: errors.length === 0, errors, warnings }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run') || process.env.DRY_RUN === '1'
  const url = resolveWebhookUrl({
    supabaseUrl: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    projectRef: process.env.SUPABASE_PROJECT_REF,
  })

  if (!url) {
    console.error(
      'Missing SUPABASE_PROJECT_REF (or SUPABASE_URL / VITE_SUPABASE_URL) to build the telegram-link webhook URL.'
    )
    process.exit(1)
  }

  const validation = validateWebhookConfig({
    mainToken: process.env.TELEGRAM_BOT_TOKEN,
    mainSecret: process.env.TELEGRAM_WEBHOOK_SECRET,
    devToken: process.env.TELEGRAM_DEV_BOT_TOKEN,
    devSecret: process.env.TELEGRAM_DEV_WEBHOOK_SECRET,
    mainUsername: process.env.VITE_TELEGRAM_BOT_USERNAME || process.env.TELEGRAM_BOT_USERNAME,
    devUsername: process.env.VITE_TELEGRAM_DEV_BOT_USERNAME,
  })

  const bots = [
    {
      name: 'main',
      token: process.env.TELEGRAM_BOT_TOKEN,
      secret: process.env.TELEGRAM_WEBHOOK_SECRET,
    },
    {
      name: 'dev',
      token: process.env.TELEGRAM_DEV_BOT_TOKEN,
      secret: process.env.TELEGRAM_DEV_WEBHOOK_SECRET,
    },
  ]

  if (dryRun) {
    console.log('[DRY_RUN] setWebhook config (secrets redacted):')
    for (const b of bots) {
      console.log(
        JSON.stringify({
          bot: b.name,
          url,
          allowed_updates: ALLOWED_UPDATES,
          has_token: Boolean(b.token),
          has_secret_token: Boolean(b.secret),
        })
      )
    }
    for (const w of validation.warnings) console.warn(`[WARN] ${w}`)
    if (!validation.ok) {
      for (const e of validation.errors) console.error(`[ERROR] ${e}`)
      process.exit(1)
    }
    return
  }

  for (const w of validation.warnings) console.warn(`[WARN] ${w}`)
  if (!validation.ok) {
    for (const e of validation.errors) console.error(`[ERROR] ${e}`)
    process.exit(1)
  }

  for (const b of bots) {
    if (!b.token || !b.secret) {
      console.warn(`[WARN] Skipping ${b.name}: token or webhook secret missing`)
      continue
    }
    const res = await fetch(`https://api.telegram.org/bot${b.token}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        secret_token: b.secret,
        allowed_updates: ALLOWED_UPDATES,
      }),
      signal: AbortSignal.timeout(15000),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data?.ok === false) {
      throw new Error(`setWebhook failed for ${b.name} (${res.status})`)
    }
    console.log(`setWebhook OK for ${b.name}`)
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
