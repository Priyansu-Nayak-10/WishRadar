/**
 * Curated Publisher lists, manual tier overrides, and scoring parameters
 * for WishRadar's game tier classification (AAA, AA, Indie) and deal scoring.
 */

export const MAJOR_PUBLISHERS = [
  '2K',
  '2K Games',
  'Activision',
  'Activision Blizzard',
  'Bandai Namco',
  'Bandai Namco Entertainment',
  'Bethesda',
  'Bethesda Softworks',
  'Blizzard Entertainment',
  'Bungie',
  'Capcom',
  'CD PROJEKT',
  'CD PROJEKT RED',
  'CD PROJEKT RED S.A.',
  'Deep Silver',
  'Electronic Arts',
  'EA',
  'EA Games',
  'Focus Entertainment',
  'Focus Home Interactive',
  'Gearbox Publishing',
  'IO Interactive',
  'Koei Tecmo',
  'Koei Tecmo Games',
  'Konami',
  'Lucasfilm Games',
  'LucasArts',
  'Microsoft',
  'Microsoft Studios',
  'NetEase Games',
  'Nexon',
  'Nintendo',
  'Paradox Interactive',
  'PlayStation PC LLC',
  'PlayStation Publishing',
  'Plaion',
  'Rebellion',
  'Rockstar Games',
  'Sega',
  'SEGA',
  'Sony Interactive Entertainment',
  'Square Enix',
  'Take-Two',
  'Take-Two Interactive',
  'THQ Nordic',
  'Ubisoft',
  'Valve',
  'Warner Bros.',
  'Warner Bros. Games',
  'WB Games',
  'Xbox Game Studios',
]

export const INDIE_PUBLISHERS = [
  'Annapurna Interactive',
  'Devolver Digital',
  'Team17',
  'Raw Fury',
  'TinyBuild',
  'Finji',
  'Chucklefish',
  'Supergiant Games',
  'Motion Twin',
  'Playdead',
  'Yacht Club Games',
  'Klei Entertainment',
  'Coffee Stain Publishing',
  'Thunderful Publishing',
  'Humble Games',
  'Kepler Interactive',
  'Ghost Ship Publishing',
  'New Blood Interactive',
  'Fellow Traveller',
]

const MAJOR_PUBLISHERS_LOWER = new Set(
  MAJOR_PUBLISHERS.map((p) => p.toLowerCase().trim())
)

const INDIE_PUBLISHERS_LOWER = new Set(
  INDIE_PUBLISHERS.map((p) => p.toLowerCase().trim())
)

/**
 * Manual override map: ITAD ID or normalized game slug/title -> Tier
 */
export const TIER_OVERRIDES = {
  // Known flagship AAA titles
  '018d937f-1212-7232-b23f-a046f6fd4a57': 'AAA', // The Witcher 3: Wild Hunt
  '018d937f-1207-7004-94b2-297c83f3e792': 'AAA', // Cyberpunk 2077
  '018d937f-6136-71e4-a7d4-088a2e8f58ad': 'AAA', // Marvel's Spider-Man Remastered
  '018d937f-7598-73d1-9435-6d3358dd5f98': 'AAA', // Alan Wake 2
  '018d937f-6bca-706d-9e69-8316170c379b': 'AAA', // God of War Ragnarök
  '018d937f-1216-7243-912f-98c9d09c2a21': 'AAA', // Red Dead Redemption 2
  '018d937f-1202-7170-8b10-67c858544d9c': 'AAA', // Grand Theft Auto V
  '018d937f-2713-7188-b4b9-9e87e148e6c7': 'AAA', // Elden Ring
  '018d937f-682d-704e-b565-df4d98a2e6ee': 'AAA', // Hogwarts Legacy
  '018d937f-2a3b-722a-a9a3-5c8c50401d4a': 'AAA', // Baldur's Gate 3

  // Acclaimed indies
  '018d937f-31a8-7013-863a-bb9b52a1d2bb': 'Indie', // Outer Wilds
  '018d937f-4428-71e9-9154-ecde49dfefca': 'Indie', // Stray
  '018d937e-fd59-7327-b092-ea31b923d483': 'Indie', // Hades
  '018d937f-0559-7158-b615-5c1cfad8b560': 'Indie', // Hollow Knight
  '018d937f-2877-7108-9df2-f8c5b9f71c4c': 'Indie', // Dead Cells
}

// Named quality and tier thresholds
export const MIN_DISCOUNT_PERCENT = 20
export const MIN_REGULAR_PRICE_INR = 200 // Exclude 10-50 INR asset flips/shovelware
export const HIGH_PRICE_AAA_INR = 1499 // Regular price >= 1499 INR indicates major budget

export const QUALITY_THRESHOLDS = {
  MIN_REVIEW_PERCENT: 75,
  MIN_REVIEW_COUNT: 500,
  MIN_METACRITIC: 75,
  MIN_OPENCRITIC: 75,
}

/**
 * Check if publisher is in curated major publisher list
 */
export function isMajorPublisher(publishers = []) {
  if (!Array.isArray(publishers)) return false
  return publishers.some((pub) => {
    const name = typeof pub === 'string' ? pub : pub?.name
    if (!name) return false
    const lower = name.toLowerCase().trim()
    if (MAJOR_PUBLISHERS_LOWER.has(lower)) return true
    return MAJOR_PUBLISHERS.some(
      (m) => lower.includes(m.toLowerCase()) || m.toLowerCase().includes(lower)
    )
  })
}

export function isIndiePublisher(publishers = []) {
  if (!Array.isArray(publishers)) return false
  return publishers.some((pub) => {
    const name = typeof pub === 'string' ? pub : pub?.name
    if (!name) return false
    const lower = name.toLowerCase().trim()
    if (INDIE_PUBLISHERS_LOWER.has(lower)) return true
    return INDIE_PUBLISHERS.some(
      (m) => lower.includes(m.toLowerCase()) || m.toLowerCase().includes(lower)
    )
  })
}

/**
 * Check if game has Indie tag
 */
export function hasIndieTag(tags = []) {
  if (!Array.isArray(tags)) return false
  return tags.some((t) => {
    const str = typeof t === 'string' ? t : t?.name
    return String(str || '').toLowerCase() === 'indie'
  })
}

/**
 * Assign game tier: 'AAA' | 'AA' | 'Indie'
 */
export function assignTier({
  itadId = '',
  _title = '',
  publishers = [],
  tags = [],
  regularPrice = 0,
} = {}) {
  // 1. Check manual override by ID
  if (itadId && TIER_OVERRIDES[itadId]) {
    return TIER_OVERRIDES[itadId]
  }

  const isMajor = isMajorPublisher(publishers)
  const isIndie = hasIndieTag(tags) || isIndiePublisher(publishers)
  const regular = Number(regularPrice || 0)

  // 2. AAA: Major publisher AND high regular price (or known major publisher flagship)
  if (isMajor && regular >= HIGH_PRICE_AAA_INR) {
    return 'AAA'
  }

  if (isMajor && regular >= 999) {
    return 'AAA'
  }

  // 3. Indie: has Indie tag or Indie publisher and NOT from a major publisher
  if (isIndie && !isMajor) {
    return 'Indie'
  }

  // 4. AAA if high regular price >= 2499
  if (regular >= 2499) {
    return 'AAA'
  }

  // 5. Default: AA (mid-budget, established studios, or double-A releases)
  return 'AA'
}

/**
 * Deal scoring algorithm:
 * Base: Review % (0-45 pts) + Review Count log-scaled (0-15 pts) = max 60 pts
 * Popularity: rank / waitlist (0-20 pts)
 * Discount cut boost: (0-20 pts)
 * Penalty: -15 pts if no review data exists
 * Total score: 0 to 100
 */
export function calculateDealScore({
  reviewPercent = null,
  reviewCount = 0,
  metacritic = null,
  opencritic = null,
  popularityRank = null,
  cut = 0,
  isLowestEver = false,
} = {}) {
  const hasReviews = reviewPercent != null && reviewPercent > 0
  const effectiveReviewPercent = hasReviews
    ? reviewPercent
    : (metacritic || opencritic || 70)
  const count = Number(reviewCount || 0)

  // 1. Review percent component (0 - 45)
  const scorePercent = (Math.min(Math.max(effectiveReviewPercent, 0), 100) / 100) * 45

  // 2. Review volume component (0 - 15) log10 scale
  // 100 reviews ~ 6 pts, 10,000 reviews ~ 12 pts, 100,000+ reviews ~ 15 pts
  const countFactor = count > 0 ? Math.min(Math.log10(count) / 5, 1) : 0
  const scoreVolume = countFactor * 15

  // 3. Popularity rank component (0 - 20)
  let scorePopularity = 5
  if (popularityRank != null && Number.isFinite(Number(popularityRank))) {
    const rank = Number(popularityRank)
    if (rank <= 50) scorePopularity = 20
    else if (rank <= 150) scorePopularity = 16
    else if (rank <= 500) scorePopularity = 12
    else if (rank <= 1500) scorePopularity = 8
    else scorePopularity = 5
  }

  // 4. Discount component (0 - 20)
  const discountCut = Math.min(Math.max(Number(cut || 0), 0), 90)
  const scoreDiscount = (discountCut / 90) * 17 + (isLowestEver ? 3 : 0)

  // 5. Missing reviews penalty (-15)
  const penalty = hasReviews || metacritic || opencritic ? 0 : 15

  const rawTotal = scorePercent + scoreVolume + scorePopularity + scoreDiscount - penalty
  return Math.min(Math.max(Math.round(rawTotal), 1), 100)
}
