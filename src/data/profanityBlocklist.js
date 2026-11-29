// Client-side blocklist of high-severity slurs, explicit profanity, and reserved impersonation names.
// Matching is case-insensitive, normalized for whitespace and common leetspeak substitutions.

export const RESERVED_NAMES = [
  'admin',
  'administrator',
  'wishradar',
  'mod',
  'moderator',
  'system',
  'support',
  'staff',
  'official',
  'root',
  'owner',
  'security',
]

export const PROFANITY_WORDS = [
  'nigger',
  'nigga',
  'faggot',
  'fag',
  'kike',
  'chink',
  'spic',
  'cunt',
  'twat',
  'whore',
  'slut',
  'rape',
  'pedophile',
  'pedo',
  'nazi',
  'hitler',
]

/**
 * Checks whether a display name contains profanity or reserved impersonation names.
 * @param {string} rawName
 * @returns {boolean} true if forbidden
 */
export function isForbiddenName(rawName) {
  if (!rawName || typeof rawName !== 'string') return false

  // Normalize: lower-case, leetspeak mapping, strip spaces and punctuation
  const lower = rawName.toLowerCase().trim()
  const normalized = lower
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[7+]/g, 't')
    .replace(/[^a-z0-9]/g, '')

  // Check exact reserved name matches
  if (RESERVED_NAMES.includes(lower) || RESERVED_NAMES.includes(normalized)) {
    return true
  }

  // Check profanity substrings
  for (const word of PROFANITY_WORDS) {
    if (normalized.includes(word)) {
      return true
    }
  }

  return false
}
