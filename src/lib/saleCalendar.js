const MS_PER_DAY = 86400000
const IST_TIMEZONE = 'Asia/Kolkata'

const istDayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const monthYearFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
})

const fullDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const dayMonthFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
})

const dayOnlyFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'UTC',
  day: 'numeric',
})

/**
 * Normalizes a Date, timestamp, or ISO YYYY-MM-DD string to an IST calendar day key ('YYYY-MM-DD').
 */
export function toIstDayKey(input = Date.now()) {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim()
  }
  const date = input instanceof Date ? input : new Date(input)
  if (Number.isNaN(date.getTime())) {
    return istDayFormatter.format(new Date())
  }
  return istDayFormatter.format(date)
}

/**
 * Parses a 'YYYY-MM-DD' string into UTC midnight milliseconds for exact calendar-day math.
 */
export function parseDayKeyMs(dayKey) {
  if (typeof dayKey !== 'string') return NaN
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey.trim())
  if (!match) return NaN
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const ms = Date.UTC(year, month - 1, day)
  const check = new Date(ms)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return NaN
  }
  return ms
}

/**
 * Returns integer calendar days from `fromDayKey` to `toDayKey`.
 */
export function diffDays(fromDayKey, toDayKey) {
  const fromMs = parseDayKeyMs(fromDayKey)
  const toMs = parseDayKeyMs(toDayKey)
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return NaN
  return Math.round((toMs - fromMs) / MS_PER_DAY)
}

/**
 * Computes status and countdown fields for a single sale relative to `now`.
 */
export function evaluateSale(sale, now = Date.now()) {
  if (!sale || typeof sale !== 'object') return null
  const todayKey = toIstDayKey(now)
  const startMs = parseDayKeyMs(sale.startDate)
  const endMs = parseDayKeyMs(sale.endDate)
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return null
  }

  const daysUntilStart = diffDays(todayKey, sale.startDate)
  const daysLeft = diffDays(todayKey, sale.endDate)

  let status = 'upcoming'
  if (daysLeft < 0) {
    status = 'ended'
  } else if (daysUntilStart <= 0) {
    status = 'live'
  }

  const isSoon = status === 'upcoming' && daysUntilStart <= 7

  return {
    ...sale,
    status,
    isLive: status === 'live',
    isUpcoming: status === 'upcoming',
    isEnded: status === 'ended',
    isSoon,
    daysUntilStart: Math.max(0, daysUntilStart),
    daysLeft: Math.max(0, daysLeft),
  }
}

/**
 * Returns all non-ended sales enriched with status and sorted chronologically by startDate.
 */
export function getVisibleSales(sales = [], now = Date.now()) {
  if (!Array.isArray(sales)) return []
  return sales
    .map((sale) => evaluateSale(sale, now))
    .filter((sale) => sale && !sale.isEnded)
    .sort((a, b) => {
      if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate)
      return a.endDate.localeCompare(b.endDate)
    })
}

/**
 * Filters enriched or raw sales by store chip ('all' | 'pc' | 'ps' | 'xbox').
 */
export function filterSalesByStore(sales = [], store = 'all') {
  if (!Array.isArray(sales)) return []
  if (!store || store === 'all') return sales
  return sales.filter((sale) => Array.isArray(sale.stores) && sale.stores.includes(store))
}

/**
 * Returns the next upcoming sale (or null if none).
 */
export function getNextUpcomingSale(sales = [], now = Date.now()) {
  const visible = getVisibleSales(sales, now)
  return visible.find((sale) => sale.isUpcoming) || null
}

/**
 * Returns the featured sale for the Home banner:
 * prioritizes the live sale that ends soonest; if none is live, returns the next upcoming sale.
 * Returns null if neither exists.
 */
export function getFeaturedHomeSale(sales = [], now = Date.now()) {
  const visible = getVisibleSales(sales, now)
  const live = visible
    .filter((sale) => sale.isLive)
    .sort((a, b) => {
      if (a.endDate !== b.endDate) return a.endDate.localeCompare(b.endDate)
      return a.startDate.localeCompare(b.startDate)
    })
  if (live.length > 0) return live[0]
  return visible.find((sale) => sale.isUpcoming) || null
}

export function hasLiveSale(sales = [], now = Date.now()) {
  return getVisibleSales(sales, now).some((sale) => sale.isLive)
}

export function formatBannerCountdown(sale) {
  if (!sale) return ''
  if (sale.isLive) {
    if (sale.daysLeft <= 0) return 'Ends today'
    if (sale.daysLeft === 1) return '1 day left'
    return `${sale.daysLeft} days left`
  }
  if (sale.daysUntilStart <= 0) return 'Starts today'
  if (sale.daysUntilStart === 1) return '1 day to go'
  return `${sale.daysUntilStart} days to go`
}

/**
 * Groups visible sales by start month ('YYYY-MM') in chronological order.
 */
export function groupSalesByMonth(sales = []) {
  const groups = []
  const byMonth = new Map()

  for (const sale of sales) {
    const startMs = parseDayKeyMs(sale?.startDate)
    if (!Number.isFinite(startMs)) continue
    const monthKey = sale.startDate.slice(0, 7)
    let group = byMonth.get(monthKey)
    if (!group) {
      group = {
        monthKey,
        monthLabel: monthYearFormatter.format(new Date(startMs)),
        sales: [],
      }
      byMonth.set(monthKey, group)
      groups.push(group)
    }
    group.sales.push(sale)
  }

  return groups
}

/**
 * Formats a single ISO date ('YYYY-MM-DD') as e.g. "30 Nov 2026".
 */
export function formatSaleDate(dayKey) {
  const ms = parseDayKeyMs(dayKey)
  if (!Number.isFinite(ms)) return ''
  return fullDateFormatter.format(new Date(ms))
}

/**
 * Formats a sale's date range cleanly, handling single-day, same-month, same-year, and cross-year ranges.
 */
export function formatSaleDateRange(startDate, endDate) {
  const startMs = parseDayKeyMs(startDate)
  const endMs = parseDayKeyMs(endDate)
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return ''

  const start = new Date(startMs)
  const end = new Date(endMs)

  if (startDate === endDate) {
    return fullDateFormatter.format(start)
  }

  const sameYear = start.getUTCFullYear() === end.getUTCFullYear()
  const sameMonth = sameYear && start.getUTCMonth() === end.getUTCMonth()

  if (sameMonth) {
    return `${dayOnlyFormatter.format(start)} – ${fullDateFormatter.format(end)}`
  }
  if (sameYear) {
    return `${dayMonthFormatter.format(start)} – ${fullDateFormatter.format(end)}`
  }
  return `${fullDateFormatter.format(start)} – ${fullDateFormatter.format(end)}`
}

export function formatDaysUntilLabel(daysUntilStart) {
  if (daysUntilStart <= 0) return 'Starts today'
  if (daysUntilStart === 1) return 'Starts in 1 day'
  return `Starts in ${daysUntilStart} days`
}

export function formatDaysLeftLabel(daysLeft) {
  if (daysLeft <= 0) return 'Ends today'
  if (daysLeft === 1) return 'Ends in 1 day'
  return `Ends in ${daysLeft} days`
}

/**
 * Explicit IST (UTC+05:30) timestamp helpers for sale calendar entries.
 * Date-only entries (`YYYY-MM-DD`) start at 00:00:00 IST and end at 23:59:59 IST.
 */
export function parseIstStartMs(saleOrDayKey) {
  if (saleOrDayKey && typeof saleOrDayKey === 'object') {
    if (saleOrDayKey.startTimestamp) {
      const ts = Date.parse(saleOrDayKey.startTimestamp)
      if (Number.isFinite(ts)) return ts
    }
    saleOrDayKey = saleOrDayKey.startDate
  }
  if (typeof saleOrDayKey !== 'string') return NaN
  const clean = saleOrDayKey.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return Date.parse(clean)
  return Date.parse(`${clean}T00:00:00.000+05:30`)
}

export function parseIstEndMs(saleOrDayKey) {
  if (saleOrDayKey && typeof saleOrDayKey === 'object') {
    if (saleOrDayKey.endTimestamp) {
      const ts = Date.parse(saleOrDayKey.endTimestamp)
      if (Number.isFinite(ts)) return ts
    }
    saleOrDayKey = saleOrDayKey.endDate
  }
  if (typeof saleOrDayKey !== 'string') return NaN
  const clean = saleOrDayKey.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return Date.parse(clean)
  return Date.parse(`${clean}T23:59:59.999+05:30`)
}

/**
 * Computes exact live countdown breakdown, urgency state (<24h), elapsed progress %,
 * and screen-reader label for a sale relative to `now`.
 */
export function computeSaleCountdown(sale, now = Date.now()) {
  if (!sale) return null
  const startMs = parseIstStartMs(sale)
  const endMs = parseIstEndMs(sale)
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return null
  }

  const isLive = now >= startMs && now < endMs
  const isUpcoming = now < startMs
  const isEnded = now >= endMs

  if (isEnded) {
    return {
      isLive: false,
      isUpcoming: false,
      isEnded: true,
      label: 'Sale ended',
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      showDays: false,
      isUrgent: false,
      progressPercent: 100,
      srLabel: 'Sale ended',
    }
  }

  const remainingMs = Math.max(0, isLive ? endMs - now : startMs - now)
  const totalSec = Math.floor(remainingMs / 1000)
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60

  const label = isLive ? 'Ends in' : 'Starts in'
  const showDays = days > 0
  const isUrgent = isLive && remainingMs < MS_PER_DAY
  const progressPercent = isLive
    ? Number(Math.min(100, Math.max(0, ((now - startMs) / (endMs - startMs)) * 100)).toFixed(2))
    : 0

  const parts = []
  if (days > 0) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`)
  if (hours > 0 || days > 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`)
  parts.push(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`)
  const srLabel = `${label} ${parts.join(' ')}`

  return {
    isLive,
    isUpcoming,
    isEnded: false,
    label,
    days,
    hours,
    minutes,
    seconds,
    showDays,
    isUrgent,
    progressPercent,
    srLabel,
  }
}
