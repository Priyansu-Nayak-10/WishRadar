export const STALE_THRESHOLD_MS = 2 * 60 * 60 * 1000
export const REMINDER_INTERVAL_MS = 24 * 60 * 60 * 1000

export function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const encoder = new TextEncoder()
  const bytesA = encoder.encode(a)
  const bytesB = encoder.encode(b)
  const maxLen = Math.max(bytesA.length, bytesB.length)
  let diff = bytesA.length ^ bytesB.length
  for (let i = 0; i < maxLen; i++) {
    diff |= (bytesA[i] || 0) ^ (bytesB[i] || 0)
  }
  return diff === 0 && bytesA.length > 0
}

export function selectHealthCheckToken({ devToken, mainToken } = {}) {
  if (devToken && String(devToken).trim()) {
    return { token: String(devToken).trim(), bot: 'dev', usedFallback: false }
  }
  if (mainToken && String(mainToken).trim()) {
    return { token: String(mainToken).trim(), bot: 'main', usedFallback: true }
  }
  return { token: null, bot: null, usedFallback: false }
}

export function formatIstTimestamp(isoOrDate) {
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate)
  if (Number.isNaN(date.getTime())) return 'Unknown'
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
  return `${formatted} IST`
}

export function buildHealthMessage({ type, jobName, lastSuccessAt, now }) {
  const lastSuccessIst = formatIstTimestamp(lastSuccessAt)
  const nowIst = formatIstTimestamp(now)

  if (type === 'recovered') {
    return (
      `RECOVERED: ${jobName}\n` +
      `Job is healthy again.\n` +
      `Last success: ${lastSuccessIst}\n` +
      `Checked at: ${nowIst}`
    )
  }

  if (type === 'reminder') {
    return (
      `STILL FAILING (24h reminder): ${jobName}\n` +
      `No successful run for over 2 hours.\n` +
      `Last success: ${lastSuccessIst}`
    )
  }

  return (
    `JOB STALE WARNING: ${jobName}\n` +
    `No successful run for over 2 hours.\n` +
    `Last success: ${lastSuccessIst}`
  )
}

export async function runHealthCheck({
  providedSecret,
  expectedSecret,
  adminChatId,
  readJobs,
  updateJob,
  sendTelegram,
  now = new Date(),
}) {
  if (!expectedSecret || !providedSecret || !timingSafeEqual(providedSecret, expectedSecret)) {
    return { status: 401, body: { error: 'Unauthorized' } }
  }

  if (!adminChatId) {
    return { status: 500, body: { error: 'ADMIN_TELEGRAM_CHAT_ID is not configured' } }
  }

  const nowDate = now instanceof Date ? now : new Date(now)
  const nowMs = nowDate.getTime()
  const nowIso = nowDate.toISOString()

  const jobs = await readJobs()
  const results = []

  for (const job of jobs || []) {
    const lastSuccessMs = job.last_success_at ? Date.parse(job.last_success_at) : NaN
    const isStale = !Number.isFinite(lastSuccessMs) || nowMs - lastSuccessMs > STALE_THRESHOLD_MS

    if (!isStale) {
      if (job.failing_since) {
        const text = buildHealthMessage({
          type: 'recovered',
          jobName: job.job_name,
          lastSuccessAt: job.last_success_at,
          now: nowDate,
        })
        const sendRes = await sendTelegram({ chatId: adminChatId, text })
        if (sendRes?.ok) {
          await updateJob(job.job_name, {
            failing_since: null,
            last_warned_at: null,
            updated_at: nowIso,
          })
          results.push({ job_name: job.job_name, action: 'recovered_notified' })
        } else {
          results.push({ job_name: job.job_name, action: 'recovered_send_failed' })
        }
      } else {
        results.push({ job_name: job.job_name, action: 'healthy' })
      }
      continue
    }

    // Job is stale (> 2 hours since last_success_at)
    if (!job.failing_since) {
      const text = buildHealthMessage({
        type: 'warning',
        jobName: job.job_name,
        lastSuccessAt: job.last_success_at,
        now: nowDate,
      })
      const sendRes = await sendTelegram({ chatId: adminChatId, text })
      if (sendRes?.ok) {
        await updateJob(job.job_name, {
          failing_since: nowIso,
          last_warned_at: nowIso,
          updated_at: nowIso,
        })
        results.push({ job_name: job.job_name, action: 'warned_first' })
      } else {
        results.push({ job_name: job.job_name, action: 'warn_send_failed' })
      }
      continue
    }

    const lastWarnedMs = job.last_warned_at ? Date.parse(job.last_warned_at) : NaN
    const reminderDue =
      !Number.isFinite(lastWarnedMs) || nowMs - lastWarnedMs >= REMINDER_INTERVAL_MS

    if (reminderDue) {
      const text = buildHealthMessage({
        type: 'reminder',
        jobName: job.job_name,
        lastSuccessAt: job.last_success_at,
        now: nowDate,
      })
      const sendRes = await sendTelegram({ chatId: adminChatId, text })
      if (sendRes?.ok) {
        await updateJob(job.job_name, {
          last_warned_at: nowIso,
          updated_at: nowIso,
        })
        results.push({ job_name: job.job_name, action: 'warned_reminder' })
      } else {
        results.push({ job_name: job.job_name, action: 'reminder_send_failed' })
      }
    } else {
      results.push({ job_name: job.job_name, action: 'stale_suppressed' })
    }
  }

  return { status: 200, body: { ok: true, checkedAt: nowIso, results } }
}
