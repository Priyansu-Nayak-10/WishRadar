import { pathToFileURL } from 'node:url'
import { logError } from '../supabase/functions/_shared/errorLog.mjs'
import {
  digestDue,
  escapeTelegramHtml,
  isInQuietHours,
} from '../supabase/functions/_shared/telegramPrefs.mjs'
import {
  createRateLimiter,
  selectBotTokenForUser,
  sendWithRetries,
} from './lib/telegramAlertHelpers.mjs'
import { supabaseSelectAll } from './sendTelegramAlerts.mjs'

function getConfig() {
  return {
    DRY_RUN: process.env.DRY_RUN === '1' || process.argv.includes('--dry-run'),
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_KEY:
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_SECRET_KEY,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_DEV_BOT_TOKEN: process.env.TELEGRAM_DEV_BOT_TOKEN,
  }
}

export function buildDigestMessage({
  mode = 'daily',
  freeGames = [],
  topDeals = [],
  wishlistDeals = [],
} = {}) {
  if (freeGames.length === 0 && topDeals.length === 0 && wishlistDeals.length === 0) {
    return null
  }

  const header = mode === 'weekly' ? '<b>WishRadar Weekly Digest</b>' : '<b>WishRadar Daily Digest</b>'
  const sections = [header]
  let omitted = 0

  const addSection = (title, items, formatLine, maxItems = 5) => {
    if (!items.length) return
    sections.push('', `<b>${escapeTelegramHtml(title)}</b>`)
    const shown = items.slice(0, maxItems)
    omitted += Math.max(0, items.length - shown.length)
    for (const item of shown) {
      sections.push(`• ${formatLine(item)}`)
    }
  }

  addSection('Free Games Now', freeGames, (g) => {
    const plat = g.platform ? ` (${escapeTelegramHtml(g.platform)})` : ''
    return `${escapeTelegramHtml(g.title)}${plat}`
  })

  addSection('Wishlist Deals', wishlistDeals, (d) =>
    `${escapeTelegramHtml(d.title)} — ₹${Math.round(Number(d.price || 0))} (-${Math.round(Number(d.cut || 0))}%)`
  )

  addSection('Top Deals', topDeals, (d) =>
    `${escapeTelegramHtml(d.title)} — ₹${Math.round(Number(d.price || 0))} (-${Math.round(Number(d.cut || 0))}%)`
  )

  if (omitted > 0) {
    sections.push('', `+${omitted} more on https://wishradar.vercel.app`)
  }

  let text = sections.join('\n')
  if (text.length > 4096) {
    const footer = `\n\n+${Math.max(1, omitted)} more on https://wishradar.vercel.app`
    text = `${text.slice(0, 4096 - footer.length)}${footer}`
  }

  return {
    text,
    parseMode: 'HTML',
    replyMarkup: {
      inline_keyboard: [[{ text: 'Open WishRadar', url: 'https://wishradar.vercel.app' }]],
    },
  }
}

async function supabaseRequest(method, path, body, prefer) {
  const { SUPABASE_URL, SUPABASE_KEY } = getConfig()
  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (prefer) headers.Prefer = prefer

  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(`Supabase ${method} ${path} failed (${res.status}): ${detail}`)
  }
  if (res.status === 204) return null
  const text = await res.text()
  return text.trim() ? JSON.parse(text) : null
}

async function loadTopDealsFromDisk() {
  try {
    const fs = await import('node:fs/promises')
    const raw = JSON.parse(
      await fs.readFile(new URL('../public/data/itad-deals.json', import.meta.url), 'utf8')
    )
    const deals = Array.isArray(raw?.deals) ? raw.deals : Array.isArray(raw) ? raw : []
    return deals.slice(0, 20)
  } catch {
    return []
  }
}

export async function runDigests({ now = new Date() } = {}) {
  const {
    DRY_RUN,
    SUPABASE_URL,
    SUPABASE_KEY,
    TELEGRAM_BOT_TOKEN,
    TELEGRAM_DEV_BOT_TOKEN,
  } = getConfig()

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    if (DRY_RUN) {
      console.log('DRY_RUN: SUPABASE_URL/KEY not set; skipping live digest run.')
      return { sent: 0, skipped: 0 }
    }
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  }

  const settings = await supabaseSelectAll(
    'notification_settings?select=*&digest_mode=neq.off',
    {
      orderBy: 'user_id',
      fetchPage: (p) => supabaseRequest('GET', p),
    }
  )

  const dueSettings = settings.filter(
    (setting) =>
      digestDue(
        now,
        setting.timezone,
        setting.digest_hour,
        setting.digest_weekday,
        setting.digest_mode,
        setting.digest_last_sent_at
      ) &&
      !(
        setting.quiet_enabled &&
        isInQuietHours(now, setting.timezone, setting.quiet_start, setting.quiet_end)
      )
  )

  if (dueSettings.length === 0) {
    console.log(`DIGEST_SUMMARY sent=0 skipped=${settings.length} (none due)`)
    return { sent: 0, skipped: settings.length }
  }

  const [connections, freeWindows, wishlistRows, topDeals] = await Promise.all([
    supabaseSelectAll('telegram_connections?select=*&active=eq.true', {
      orderBy: 'id',
      fetchPage: (p) => supabaseRequest('GET', p),
    }),
    supabaseSelectAll(
      `free_game_windows?select=game_key,title,platform,end_at&end_at=gt.${encodeURIComponent(now.toISOString())}`,
      { orderBy: 'game_key', fetchPage: (p) => supabaseRequest('GET', p) }
    ),
    supabaseSelectAll('saved_games?select=user_id,title&list_type=eq.wishlist', {
      orderBy: 'id',
      fetchPage: (p) => supabaseRequest('GET', p),
    }),
    loadTopDealsFromDisk(),
  ])

  const dealsByTitle = new Map(
    topDeals.map((d) => [String(d.title || '').trim().toLowerCase(), d])
  )
  const connByUser = new Map(connections.map((c) => [c.user_id, c]))
  const rateLimiter = createRateLimiter({ perChatMs: 1100, minGlobalGapMs: 50 })

  let sent = 0
  let skipped = settings.length - dueSettings.length

  for (const setting of dueSettings) {
    const conn = connByUser.get(setting.user_id)
    if (!conn) {
      skipped++
      continue
    }

    const userWish = wishlistRows.filter((w) => w.user_id === setting.user_id)
    const wishlistDeals = userWish
      .map((w) => dealsByTitle.get(String(w.title || '').trim().toLowerCase()))
      .filter(Boolean)

    const payload = buildDigestMessage({
      mode: setting.digest_mode,
      freeGames: freeWindows,
      topDeals: topDeals.slice(0, 5),
      wishlistDeals,
    })
    if (!payload) {
      skipped++
      continue
    }

    if (DRY_RUN) {
      console.log(`[DRY_RUN] digest user=${setting.user_id} mode=${setting.digest_mode}`)
      sent++
      continue
    }

    const { token } = selectBotTokenForUser(conn, {
      mainToken: TELEGRAM_BOT_TOKEN,
      devToken: TELEGRAM_DEV_BOT_TOKEN,
    })
    if (!token) continue

    const res = await sendWithRetries({
      chatId: conn.chat_id,
      payload,
      sendFn: async (chatId, msg) => {
        await rateLimiter.wait(chatId)
        const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: msg.text,
            parse_mode: msg.parseMode,
            reply_markup: msg.replyMarkup,
            disable_web_page_preview: true,
          }),
          signal: AbortSignal.timeout(15000),
        })
        const data = await r.json().catch(() => ({}))
        return { status: r.status, ok: r.ok && data?.ok !== false, description: data?.description }
      },
    })

    if (res.ok) {
      sent++
      await supabaseRequest(
        'PATCH',
        `notification_settings?user_id=eq.${encodeURIComponent(setting.user_id)}`,
        { digest_last_sent_at: now.toISOString() },
        'return=minimal'
      ).catch((err) =>
        logError({
          supabaseUrl: SUPABASE_URL,
          serviceKey: SUPABASE_KEY,
          job: 'telegram-digests',
          message: `digest_last_sent_at update failed: ${err?.message || err}`,
        })
      )
    }
  }

  if (!DRY_RUN) {
    const finishedAt = new Date().toISOString()
    await supabaseRequest(
      'POST',
      'job_health?on_conflict=job_name',
      [{ job_name: 'telegram-digests', last_success_at: finishedAt, updated_at: finishedAt }],
      'resolution=merge-duplicates,return=minimal'
    ).catch((err) =>
      logError({
        supabaseUrl: SUPABASE_URL,
        serviceKey: SUPABASE_KEY,
        job: 'telegram-digests',
        message: `job_health update failed: ${err?.message || err}`,
      })
    )
  }

  console.log(`DIGEST_SUMMARY sent=${sent} skipped=${skipped}`)
  return { sent, skipped }
}

const isMainModule =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href

if (isMainModule) {
  runDigests().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
