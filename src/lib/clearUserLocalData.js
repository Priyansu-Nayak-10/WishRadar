/**
 * Keys removed on user sign-out:
 * - wishradar_library: local library cache / guest library
 * - wishradar_wishlist: local wishlist cache / guest wishlist
 * - wishradar_user_profile: cached user display name, avatar, and userId
 * - wishradar_alert_sensitivity: user alert threshold preference
 * - wishradar_wishlist_itad_v1: price cache derived from wishlist titles
 *
 * Excluded from removal:
 * - wishradar_free_telegram_dismissed: UI preference banner dismissal
 * - public catalog and news caches
 */
export const USER_LOCAL_STORAGE_KEYS = [
  'wishradar_library',
  'wishradar_wishlist',
  'wishradar_user_profile',
  'wishradar_alert_sensitivity',
  'wishradar_wishlist_itad_v1',
  'wishradar_saved_games_owner',
]

/**
 * Clears user-specific local storage keys safely within a try/catch.
 * Leaves UI preferences (e.g. banner dismissals) and public caches intact.
 */
export function clearUserLocalData() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    for (const key of USER_LOCAL_STORAGE_KEYS) {
      window.localStorage.removeItem(key)
    }
    if (window.sessionStorage) {
      for (let index = window.sessionStorage.length - 1; index >= 0; index--) {
        const key = window.sessionStorage.key(index)
        if (key?.startsWith('wishradar_itad_price_v2_')) {
          window.sessionStorage.removeItem(key)
        }
      }
    }
  } catch {
    // Graceful no-op if storage is blocked or unavailable
  }
}
