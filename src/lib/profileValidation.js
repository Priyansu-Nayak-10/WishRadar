import { isForbiddenName } from '../data/profanityBlocklist.js'

export const DISPLAY_NAME_REGEX = /^[A-Za-z0-9_ ]{3,20}$/
export const DEFAULT_AVATAR_ID = 'dealhunter'

/**
 * Validates a display name candidate.
 * Returns { valid: boolean, error: string | null, value: string }
 */
export function validateDisplayName(name) {
  if (typeof name !== 'string') {
    return { valid: false, error: 'Display name is required.', value: '' }
  }

  const trimmed = name.trim()

  if (trimmed.length < 3) {
    return {
      valid: false,
      error: 'Display name must be at least 3 characters.',
      value: trimmed,
    }
  }

  if (trimmed.length > 20) {
    return {
      valid: false,
      error: 'Display name must be at most 20 characters.',
      value: trimmed,
    }
  }

  if (!DISPLAY_NAME_REGEX.test(trimmed)) {
    return {
      valid: false,
      error: 'Only letters, numbers, spaces, and underscores are allowed.',
      value: trimmed,
    }
  }

  if (isForbiddenName(trimmed)) {
    return {
      valid: false,
      error: 'This display name is not allowed.',
      value: trimmed,
    }
  }

  return { valid: true, error: null, value: trimmed }
}

/**
 * Extracts a sensible default display name from auth user session metadata or email.
 * Defaults to 'Hunter' if nothing can be extracted.
 */
export function getDefaultDisplayName(user) {
  if (!user) return 'Hunter'

  // Try user_metadata (e.g. Google OAuth full_name, name, user_name)
  const meta = user.user_metadata || {}
  const rawCandidate = meta.full_name || meta.name || meta.user_name || meta.preferred_username

  if (rawCandidate && typeof rawCandidate === 'string') {
    // Sanitize and trim
    const sanitized = rawCandidate.replace(/[^A-Za-z0-9_ ]/g, '').trim().slice(0, 20)
    if (sanitized.length >= 3 && !isForbiddenName(sanitized)) {
      return sanitized
    }
  }

  // Fallback to email prefix
  const email = user.email || ''
  const emailPrefix = email.split('@')[0] || ''
  const sanitizedEmail = emailPrefix.replace(/[^A-Za-z0-9_ ]/g, '').trim().slice(0, 20)
  if (sanitizedEmail.length >= 3 && !isForbiddenName(sanitizedEmail)) {
    // Capitalize first character
    return sanitizedEmail.charAt(0).toUpperCase() + sanitizedEmail.slice(1)
  }

  return 'Hunter'
}

const LOCAL_STORAGE_KEY = 'wishradar_user_profile'

/**
 * Reads cached profile from localStorage.
 * If expectedUserId is provided, ensures cache belongs to that user.
 * Older caches without userId or caches with mismatched userId are treated as a mismatch (return null).
 */
export function getCachedProfile(expectedUserId) {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null

    if (expectedUserId) {
      if (!parsed.userId || parsed.userId !== expectedUserId) {
        return null
      }
    }

    return parsed
  } catch {
    return null
  }
}

/**
 * Saves profile to localStorage cache, preserving or setting userId for safety against account switching.
 */
export function setCachedProfile(profile, userId) {
  try {
    if (!profile) {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY)
    } else {
      const payload = {
        ...profile,
        ...(userId ? { userId } : (profile.userId ? { userId: profile.userId } : {})),
      }
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload))
    }
  } catch {}
}
