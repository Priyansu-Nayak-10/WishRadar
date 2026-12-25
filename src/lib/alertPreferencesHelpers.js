export const DEFAULT_ALERT_TIMEZONE = 'Asia/Kolkata'

export function buildNotificationSettingsPayload({
  userId,
  enabled,
  mode,
  platforms,
  endingHours,
  existingTimezone,
}) {
  const tz =
    typeof existingTimezone === 'string' && existingTimezone.trim()
      ? existingTimezone.trim()
      : DEFAULT_ALERT_TIMEZONE

  return {
    user_id: userId,
    enabled,
    mode,
    platforms,
    timezone: tz,
    ending_hours: Number(endingHours),
  }
}
