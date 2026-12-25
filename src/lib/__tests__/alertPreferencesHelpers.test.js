import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildNotificationSettingsPayload,
  DEFAULT_ALERT_TIMEZONE,
} from '../alertPreferencesHelpers.js'

describe('buildNotificationSettingsPayload (AUD-04)', () => {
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
})
