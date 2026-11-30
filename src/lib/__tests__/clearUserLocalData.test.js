import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { clearUserLocalData, USER_LOCAL_STORAGE_KEYS } from '../clearUserLocalData.js'
import { getCachedProfile, setCachedProfile } from '../profileValidation.js'

describe('clearUserLocalData & user cache separation', () => {
  let mockStore = {}

  beforeEach(() => {
    mockStore = {}
    globalThis.window = {
      localStorage: {
        getItem: (k) => (Object.prototype.hasOwnProperty.call(mockStore, k) ? mockStore[k] : null),
        setItem: (k, v) => {
          mockStore[k] = String(v)
        },
        removeItem: (k) => {
          delete mockStore[k]
        },
      },
    }
  })

  it('removes the four designated user keys on sign out', () => {
    mockStore['wishradar_library'] = JSON.stringify([{ id: 1, title: 'Hades' }])
    mockStore['wishradar_wishlist'] = JSON.stringify([{ id: 2, title: 'Celeste' }])
    mockStore['wishradar_user_profile'] = JSON.stringify({ displayName: 'Player1', avatarId: 'cyber' })
    mockStore['wishradar_alert_sensitivity'] = 'great'

    clearUserLocalData()

    for (const key of USER_LOCAL_STORAGE_KEYS) {
      assert.equal(mockStore[key], undefined, `Expected ${key} to be removed`)
    }
  })

  it('leaves excluded UI preferences and session caches alone', () => {
    mockStore['wishradar_free_telegram_dismissed'] = 'true'
    mockStore['other_random_setting'] = 'keep_me'

    clearUserLocalData()

    assert.equal(mockStore['wishradar_free_telegram_dismissed'], 'true')
    assert.equal(mockStore['other_random_setting'], 'keep_me')
  })

  it('does not throw when window or localStorage is unavailable or throws', () => {
    // Test with throwing localStorage
    globalThis.window = {
      localStorage: {
        getItem: () => {
          throw new Error('Access denied')
        },
        removeItem: () => {
          throw new Error('SecurityError: Quota or access blocked')
        },
      },
    }
    assert.doesNotThrow(() => {
      clearUserLocalData()
    })

    // Test with undefined window
    delete globalThis.window
    assert.doesNotThrow(() => {
      clearUserLocalData()
    })
  })

  it('supports user ID in cached profile and rejects mismatched or legacy cache', () => {
    // 1. Save profile with userId
    setCachedProfile({ displayName: 'Neo', avatarId: 'avatar1' }, 'user-123')
    assert.ok(mockStore['wishradar_user_profile'])

    // Reading with matching userId succeeds
    const matched = getCachedProfile('user-123')
    assert.equal(matched?.displayName, 'Neo')
    assert.equal(matched?.userId, 'user-123')

    // Reading with mismatched userId returns null
    const mismatched = getCachedProfile('user-999')
    assert.equal(mismatched, null)

    // Legacy cache without userId
    mockStore['wishradar_user_profile'] = JSON.stringify({ displayName: 'OldUser', avatarId: 'legacy' })
    // With expectedUserId, legacy cache without userId returns null (treated as mismatch)
    assert.equal(getCachedProfile('user-123'), null)
    // Without expectedUserId, still returns parsed profile for backwards compatibility
    assert.equal(getCachedProfile()?.displayName, 'OldUser')
  })
})
