import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildNotificationSettingsPayload,
  DEFAULT_ALERT_TIMEZONE,
  isValidTimeZone,
  normalizeTimeHHMM,
  validateAlertPreferences,
} from '../alertPreferencesHelpers.js'

describe('buildNotificationSettingsPayload & validation (AUD-04)', () => {
  it('preserves an existing custom timezone instead of overwriting with Asia/Kolkata', () => {
    const payload = buildNotificationSettingsPayload({
      userId: 'user-1',
      enabled: true,
      mode: 'wishlist',
      platforms: [],
      endingHours: 12,
      existingTimezone: 'America/New_York',
    })

    assert.equal(payload.timezone, 'America/New_York')
    assert.equal(payload.ending_hours, 12)
  })

  it('falls back to Asia/Kolkata when no stored timezone exists', () => {
    for (const emptyTz of [undefined, null, '', '   ']) {
      const payload = buildNotificationSettingsPayload({
        userId: 'user-2',
        enabled: false,
        mode: 'all',
        platforms: [],
        endingHours: 6,
        existingTimezone: emptyTz,
      })
      assert.equal(payload.timezone, DEFAULT_ALERT_TIMEZONE)
    }
  })

  it('validates IANA timezones, quiet hours, and digest options matching Telegram bot rules', () => {
    assert.equal(isValidTimeZone('Asia/Kolkata'), true)
    assert.equal(isValidTimeZone('America/New_York'), true)
    assert.equal(isValidTimeZone('Mars/Olympus'), false)

    assert.equal(normalizeTimeHHMM('23:00:00'), '23:00')
    assert.equal(normalizeTimeHHMM('7:05'), '07:05')
    assert.equal(normalizeTimeHHMM('25:00'), '')

    const invalidQuiet = validateAlertPreferences({
      mode: 'all',
      timezone: 'Invalid/Zone',
      quietEnabled: true,
      quietStart: '23:00',
      quietEnd: '23:00',
      digestMode: 'weekly',
      digestHour: 24,
      digestWeekday: 7,
    })
    assert.ok(invalidQuiet.timezone)
    assert.ok(invalidQuiet.quiet)
    assert.ok(invalidQuiet.digest)

    const valid = validateAlertPreferences({
      mode: 'all',
      timezone: 'Europe/London',
      quietEnabled: true,
      quietStart: '23:00',
      quietEnd: '07:00',
      digestMode: 'weekly',
      digestHour: 9,
      digestWeekday: 1,
    })
    assert.deepEqual(valid, {})
  })

  it('preserves quiet hours, digest, and timezone together without resetting unrelated settings', () => {
    const payload = buildNotificationSettingsPayload({
      userId: 'user-3',
      enabled: true,
      mode: 'all',
      platforms: [],
      endingHours: 6,
      timezone: 'Europe/London',
      quietEnabled: true,
      quietStart: '22:30:00',
      quietEnd: '06:30:00',
      digestMode: 'weekly',
      digestHour: 18,
      digestWeekday: 5,
    })

    assert.equal(payload.timezone, 'Europe/London')
    assert.equal(payload.quiet_enabled, true)
    assert.equal(payload.quiet_start, '22:30')
    assert.equal(payload.quiet_end, '06:30')
    assert.equal(payload.digest_mode, 'weekly')
    assert.equal(payload.digest_hour, 18)
    assert.equal(payload.digest_weekday, 5)
    assert.equal('alert_sensitivity' in payload, false)
  })
})
