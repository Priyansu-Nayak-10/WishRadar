export const ADDON_OR_SOUNDTRACK_RE =
  /\b(dlc|soundtrack|ost|artbook|art\s+book|season\s+pass|expansion\s+pass|upgrade\s+pack|deluxe\s+upgrade|deluxe\s+weapon|pre-?order\s+bonus|shark\s+card|add-?on)\b/i

export const EDITION_WORDS_RE =
  /\b(digital\s+deluxe|deluxe|gold|ultimate|complete|goty|game\s+of\s+the\s+year|definitive|collector(?:'s)?|premium|special|enhanced|anniversary|royal|director(?:'s)?\s+cut)\b/i

export function isAddonOrDlcTitle(title = '') {
  return ADDON_OR_SOUNDTRACK_RE.test(String(title || ''))
}

export function isEditionQuery(query = '') {
  const q = String(query || '')
  return EDITION_WORDS_RE.test(q) || /\bedition\b/i.test(q)
}

export function shouldExcludeSearchCandidate(candidate, query = '') {
  if (!candidate || !candidate.title) return true
  const isDlc = String(candidate.type || '').toLowerCase() === 'dlc' || isAddonOrDlcTitle(candidate.title)
  if (!isDlc) return false
  // An edition query (e.g. "Resident Evil 4 Deluxe Edition") must never match a DLC/weapon/soundtrack
  if (isEditionQuery(query) && !isAddonOrDlcTitle(query)) {
    return true
  }
  return false
}

export function normalizeTitleAndEdition(title = '') {
  const raw = String(title || '').toLowerCase()
  const editionMatch = raw.match(EDITION_WORDS_RE)
  let edition = editionMatch ? editionMatch[1].replace(/['’]s/g, '').replace(/\s+/g, ' ').trim() : 'base'
  if (edition === 'digital deluxe') edition = 'deluxe'
  if (edition === 'game of the year') edition = 'goty'

  const base = raw
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(standard\s+edition|edition)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const baseNoYear = base.replace(/\s+(?:19|20)\d{2}$/, '').trim()
  return { base, baseNoYear, edition }
}
