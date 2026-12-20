export const DEFAULT_TIMEZONE = 'Asia/Kolkata'

const WEEKDAY_MAP = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
}

export function isValidTimeZone(tz) {
  if (!tz || typeof tz !== 'string' || !tz.trim()) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() }).format(new Date())
    return true
  } catch {
    return false
  }
}

export function resolveTimeZone(tz) {
  return isValidTimeZone(tz) ? tz.trim() : DEFAULT_TIMEZONE
}

/**
 * Returns local calendar & clock parts in `tz` using Intl (DST-safe).
 * weekday: 0 (Sun) .. 6 (Sat)
 */
export function getLocalTimeParts(now = new Date(), tz = DEFAULT_TIMEZONE) {
  const date = now instanceof Date ? now : new Date(now)
  const zone = resolveTimeZone(tz)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  const get = (type) => parts.find((p) => p.type === type)?.value || ''
  const rawHour = Number(get('hour'))
  const hour = rawHour === 24 ? 0 : rawHour
  const minute = Number(get('minute'))
  const weekdayStr = get('weekday').slice(0, 3).toLowerCase()
  const weekday = WEEKDAY_MAP[weekdayStr] ?? 0
  const dateKey = `${get('year')}-${get('month')}-${get('day')}`

  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    weekday,
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
    dateKey,
  }
}

export function parseTimeMinutes(value) {
  if (!value || typeof value !== 'string') return null
  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null
  }
  return h * 60 + m
}

export function formatMinutesAsHHMM(totalMinutes) {
  if (!Number.isFinite(totalMinutes)) return ''
  const norm = ((Math.trunc(totalMinutes) % 1440) + 1440) % 1440
  const h = String(Math.floor(norm / 60)).padStart(2, '0')
  const m = String(norm % 60).padStart(2, '0')
  return `${h}:${m}`
}

/**
 * Checks whether `now` falls inside `[start, end)` in `tz`.
 * Handles windows crossing midnight (e.g. 23:00 -> 07:00).
 */
export function isInQuietHours(now, tz, start, end) {
  const startMin = parseTimeMinutes(start)
  const endMin = parseTimeMinutes(end)
  if (startMin === null || endMin === null || startMin === endMin) {
    return false
  }
  const { totalMinutes } = getLocalTimeParts(now, tz)
  if (startMin < endMin) {
    return totalMinutes >= startMin && totalMinutes < endMin
  }
  // Crosses midnight
  return totalMinutes >= startMin || totalMinutes < endMin
}

/**
 * Returns the next UTC Date when quiet hours end if currently inside quiet hours,
 * or null if not currently in quiet hours. Uses 15-min steps (DST-safe via Intl).
 */
export function nextQuietEnd(now, tz, start, end) {
  const date = now instanceof Date ? now : new Date(now)
  if (!isInQuietHours(date, tz, start, end)) return null
  const endMin = parseTimeMinutes(end)
  if (endMin === null) return null

  const zone = resolveTimeZone(tz)
  // Step forward in 15-minute increments up to 24h+15m until local clock reaches/exits quiet hours
  const startMs = date.getTime()
  const stepMs = 15 * 60 * 1000
  for (let i = 1; i <= 97; i++) {
    const candidate = new Date(startMs + i * stepMs)
    if (!isInQuietHours(candidate, zone, start, end)) {
      // Refine to exact minute within the 15-minute bracket
      for (let m = 14; m >= 0; m--) {
        const finer = new Date(candidate.getTime() - m * 60 * 1000)
        if (!isInQuietHours(finer, zone, start, end)) {
          return finer
        }
      }
      return candidate
    }
  }
  return new Date(startMs + 24 * 60 * 60 * 1000)
}

export function isSnoozed(snoozes, userId, gameKey, now = new Date()) {
  if (!snoozes || !userId || !gameKey) return false
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  if (!Number.isFinite(nowMs)) return false

  if (snoozes instanceof Map) {
    const until = snoozes.get(`${userId}|${gameKey}`)
    if (!until) return false
    const untilMs = Date.parse(until)
    return Number.isFinite(untilMs) && untilMs > nowMs
  }

  if (Array.isArray(snoozes)) {
    return snoozes.some((row) => {
      if (!row || row.user_id !== userId || row.game_key !== gameKey) return false
      const untilMs = Date.parse(row.snoozed_until)
      return Number.isFinite(untilMs) && untilMs > nowMs
    })
  }

  return false
}

export function digestDue(now, tz, hour = 9, weekday = 1, mode = 'off', lastSentAt = null) {
  if (!mode || mode === 'off') return false
  const nowDate = now instanceof Date ? now : new Date(now)
  if (!Number.isFinite(nowDate.getTime())) return false

  const targetHour = Number.isInteger(Number(hour)) ? Number(hour) : 9
  const targetWeekday = Number.isInteger(Number(weekday)) ? Number(weekday) : 1
  const local = getLocalTimeParts(nowDate, tz)

  if (local.hour !== targetHour) return false
  if (mode === 'weekly' && local.weekday !== targetWeekday) return false

  if (lastSentAt) {
    const lastDate = new Date(lastSentAt)
    if (Number.isFinite(lastDate.getTime())) {
      const lastLocal = getLocalTimeParts(lastDate, tz)
      if (lastLocal.dateKey === local.dateKey) {
        return false
      }
    }
  }

  return true
}

export function escapeTelegramHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function truncateTelegramText(text, limit = 4096, suffix = '\n…') {
  const str = String(text ?? '')
  if (str.length <= limit) return str
  const maxBase = Math.max(0, limit - suffix.length)
  return `${str.slice(0, maxBase)}${suffix}`
}

export function paginateItems(items = [], page = 1, pageSize = 5) {
  const list = Array.isArray(items) ? items : []
  const totalItems = list.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const parsed = Number.parseInt(String(page), 10)
  const currentPage = Number.isFinite(parsed)
    ? Math.min(Math.max(1, parsed), totalPages)
    : 1
  const startIdx = (currentPage - 1) * pageSize
  return {
    items: list.slice(startIdx, startIdx + pageSize),
    page: currentPage,
    totalPages,
    totalItems,
    hasPrev: currentPage > 1,
    hasNext: currentPage < totalPages,
  }
}
