/**
 * Shared search text normalization, compact matching, and ranking helpers.
 * Used across HeaderSearch, Discover search, api/itad-search.js, and title matching.
 */

export function normalizeSearchText(raw) {
  if (!raw || typeof raw !== 'string') return ''
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip diacritics/accents
    .toLowerCase()
    .replace(/['\u2018\u2019\u201A\u201B\u2032`]/g, '') // remove apostrophes
    .replace(/-/g, ' ') // replace hyphens with spaces
    .replace(/[^a-z0-9\s]/g, ' ') // strip remaining punctuation
    .replace(/\s+/g, ' ')
    .trim()
}

export function compactSearchText(raw) {
  return normalizeSearchText(raw).replace(/\s+/g, '')
}

export function matchesSearchText(title, query) {
  const normQuery = normalizeSearchText(query)
  const compactQuery = normQuery.replace(/\s+/g, '')
  if (!normQuery || !compactQuery) return false

  const normTitle = normalizeSearchText(title)
  const compactTitle = normTitle.replace(/\s+/g, '')
  if (!normTitle || !compactTitle) return false

  return normTitle.includes(normQuery) || compactTitle.includes(compactQuery)
}

/**
 * Returns a numeric rank tier (lower is better):
 * 0 = exact match
 * 1 = starts with query
 * 2 = any word starts with query
 * 3 = contains query (normalized or compact)
 * 4 = other
 */
export function getSearchMatchRank(title, query) {
  const normQuery = normalizeSearchText(query)
  const compactQuery = normQuery.replace(/\s+/g, '')
  if (!normQuery || !compactQuery) return 4

  const normTitle = normalizeSearchText(title)
  const compactTitle = normTitle.replace(/\s+/g, '')
  if (!normTitle || !compactTitle) return 4

  if (normTitle === normQuery || compactTitle === compactQuery) return 0
  if (normTitle.startsWith(normQuery) || compactTitle.startsWith(compactQuery)) return 1

  const words = normTitle.split(' ')
  if (words.some((w) => w.startsWith(normQuery))) return 2

  if (normTitle.includes(normQuery) || compactTitle.includes(compactQuery)) return 3
  return 4
}
