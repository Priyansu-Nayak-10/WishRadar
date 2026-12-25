export const DEFAULT_ALERT_TIMEZONE = 'Asia/Kolkata'
export const DEFAULT_QUIET_START = '23:00'
export const DEFAULT_QUIET_END = '07:00'
export const DIGEST_MODES = ['off', 'daily', 'weekly']

export const WEEKDAY_OPTIONS = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
]

export function isValidTimeZone(tz) {
  if (!tz || typeof tz !== 'string' || !tz.trim()) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() }).format(new Date())
    return true
  } catch {
    return false
  }
}

export function normalizeTimeHHMM(value) {
  if (!value || typeof value !== 'string') return ''
  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (!match) return ''
  const h = Number(match[1])
  const m = Number(match[2])
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return ''
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function validateAlertPreferences({
  mode,
  platforms = [],
  timezone,
  quietEnabled = false,
  quietStart = '',
  quietEnd = '',
  digestMode = 'off',
  digestHour = 9,
  digestWeekday = 1,
}) {
  const errors = {}

  if (mode === 'platform' && (!Array.isArray(platforms) || platforms.length === 0)) {
    errors.platforms = 'Please select at least one platform.'
  }

  const tz = typeof timezone === 'string' && timezone.trim() ? timezone.trim() : DEFAULT_ALERT_TIMEZONE
  if (!isValidTimeZone(tz)) {
    errors.timezone = 'Enter a valid IANA timezone (e.g. Asia/Kolkata, America/New_York).'
  }

  if (quietEnabled) {
    const startNorm = normalizeTimeHHMM(quietStart)
    const endNorm = normalizeTimeHHMM(quietEnd)
    if (!startNorm || !endNorm) {
      errors.quiet = 'Quiet hours require valid start and end times (HH:MM).'
    } else if (startNorm === endNorm) {
      errors.quiet = 'Quiet hours start and end times cannot be the same.'
    }
  }

  if (!DIGEST_MODES.includes(digestMode)) {
    errors.digest = 'Invalid digest mode.'
  } else if (digestMode !== 'off') {
    const h = Number(digestHour)
    if (!Number.isInteger(h) || h < 0 || h > 23) {
      errors.digest = 'Digest hour must be between 0 and 23.'
    }
    if (digestMode === 'weekly') {
      const wd = Number(digestWeekday)
      if (!Number.isInteger(wd) || wd < 0 || wd > 6) {
        errors.digest = 'Digest weekday must be between Sunday and Saturday.'
      }
    }
  }

  return errors
}

export function buildNotificationSettingsPayload({
  userId,
  enabled,
  mode,
  platforms,
  endingHours,
  existingTimezone,
  timezone,
  quietEnabled = false,
  quietStart = null,
  quietEnd = null,
  digestMode = 'off',
  digestHour = 9,
  digestWeekday = 1,
}) {
  const rawTz = timezone !== undefined ? timezone : existingTimezone
  const tz =
    typeof rawTz === 'string' && rawTz.trim() && isValidTimeZone(rawTz.trim())
      ? rawTz.trim()
      : DEFAULT_ALERT_TIMEZONE

  const normStart = normalizeTimeHHMM(quietStart || '') || null
  const normEnd = normalizeTimeHHMM(quietEnd || '') || null
  const safeDigestMode = DIGEST_MODES.includes(digestMode) ? digestMode : 'off'
  const parsedHour = Number(digestHour)
  const safeDigestHour =
    Number.isInteger(parsedHour) && parsedHour >= 0 && parsedHour <= 23 ? parsedHour : 9
  const parsedWeekday = Number(digestWeekday)
  const safeDigestWeekday =
    Number.isInteger(parsedWeekday) && parsedWeekday >= 0 && parsedWeekday <= 6 ? parsedWeekday : 1

  return {
    user_id: userId,
    enabled: Boolean(enabled),
    mode,
    platforms: Array.isArray(platforms) ? platforms : [],
    timezone: tz,
    ending_hours: Number(endingHours),
    quiet_enabled: Boolean(quietEnabled),
    quiet_start: Boolean(quietEnabled) ? (normStart || DEFAULT_QUIET_START) : normStart,
    quiet_end: Boolean(quietEnabled) ? (normEnd || DEFAULT_QUIET_END) : normEnd,
    digest_mode: safeDigestMode,
    digest_hour: safeDigestHour,
    digest_weekday: safeDigestWeekday,
  }
}
