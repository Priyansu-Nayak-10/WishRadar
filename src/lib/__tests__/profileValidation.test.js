import test from 'node:test'
import assert from 'node:assert/strict'
import {
  validateDisplayName,
  getDefaultDisplayName,
  DEFAULT_AVATAR_ID,
} from '../profileValidation.js'

test('profileValidation helpers', async (t) => {
  await t.test('validateDisplayName checks valid display names', () => {
    const validNames = ['DealHunter', 'Alex 99', 'pro_gamer', 'Sam', 'Legendary Gamer 2026']
    for (const name of validNames) {
      const result = validateDisplayName(name)
      assert.equal(result.valid, true, `Expected "${name}" to be valid`)
      assert.equal(result.error, null)
      assert.equal(result.value, name.trim())
    }
  })

  await t.test('validateDisplayName rejects names shorter than 3 characters', () => {
    const shortNames = ['', '   ', 'a', 'ab', '  ab  ']
    for (const name of shortNames) {
      const result = validateDisplayName(name)
      assert.equal(result.valid, false)
      assert.match(result.error, /at least 3 characters/)
    }
  })

  await t.test('validateDisplayName rejects names longer than 20 characters', () => {
    const longName = 'ThisNameIsWayTooLongForAProfile'
    const result = validateDisplayName(longName)
    assert.equal(result.valid, false)
    assert.match(result.error, /at most 20 characters/)
  })

  await t.test('validateDisplayName rejects illegal special characters', () => {
    const invalidChars = ['Gamer!', 'User@Name', '<script>', 'Hunter#1', 'Cool$hot', 'player.one']
    for (const name of invalidChars) {
      const result = validateDisplayName(name)
      assert.equal(result.valid, false)
      assert.match(result.error, /Only letters, numbers, spaces, and underscores/)
    }
  })

  await t.test('validateDisplayName rejects reserved and profanity names', () => {
    const badNames = ['admin', 'Administrator', 'WishRadar', 'System', 'Mod', 'support']
    for (const name of badNames) {
      const result = validateDisplayName(name)
      assert.equal(result.valid, false)
      assert.match(result.error, /not allowed/)
    }
  })

  await t.test('getDefaultDisplayName extracts clean name from metadata or email', () => {
    assert.equal(
      getDefaultDisplayName({ user_metadata: { full_name: 'Commander Shepard' } }),
      'Commander Shepard'
    )
    assert.equal(
      getDefaultDisplayName({ email: 'john_doe@example.com' }),
      'John_doe'
    )
    assert.equal(
      getDefaultDisplayName({ email: 'admin@wishradar.com' }),
      'Hunter' // 'admin' is forbidden, so falls back to Hunter
    )
    assert.equal(getDefaultDisplayName(null), 'Hunter')
  })

  await t.test('DEFAULT_AVATAR_ID defaults to dealhunter', () => {
    assert.equal(DEFAULT_AVATAR_ID, 'dealhunter')
  })
})
