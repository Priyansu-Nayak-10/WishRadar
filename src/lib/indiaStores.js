/**
 * Single shared India (country=IN) store allowlist & tier metadata.
 *
 * Tier 1: Official native-INR stores (exact INR, eligible for best price & Deals grid)
 * Tier 2: Authorized key/DRM stores with ITAD-converted INR (approximate "≈", eligible for best price)
 * Tier 3: Authorized key stores for Game Detail comparison list ONLY (approximate "≈", never best price)
 *
 * Everything else (including GamesPlanet UK/DE/FR, Nuuvem, GameBillet, Zapagames, AllYouPlay, etc.)
 * is excluded from display.
 */

export const APPROXIMATE_PRICE_NOTE = 'Converted from USD/EUR. Final price may vary.'

export const INDIA_STORE_TIERS = [
  // Tier 1: Native INR
  { id: 61, name: 'Steam', tier: 1, aliases: ['steam'] },
  { id: 16, name: 'Epic Game Store', tier: 1, aliases: ['epicgamestore', 'epicgames', 'epic'] },
  { id: 52, name: 'EA Store', tier: 1, aliases: ['eastore', 'ea', 'eaapp'] },
  { id: 48, name: 'Microsoft Store', tier: 1, aliases: ['microsoftstore', 'msstore', 'microsoft'] },

  // Tier 2: Converted INR (eligible for best price)
  { id: 35, name: 'GOG', tier: 2, aliases: ['gog', 'gogcom'] },
  { id: 37, name: 'Humble Store', tier: 2, aliases: ['humblestore', 'humblebundle', 'humble'] },
  { id: 6, name: 'Fanatical', tier: 2, aliases: ['fanatical'] },
  { id: 36, name: 'GreenManGaming', tier: 2, aliases: ['greenmangaming', 'gmg'] },

  // Tier 3: Converted INR (store comparison list only; never best price)
  { id: 29, name: 'GamesPlanet US', tier: 3, aliases: ['gamesplanetus'] },
  { id: null, name: 'DLGamer', tier: 3, aliases: ['dlgamer'] },
  { id: 24, name: 'GamersGate', tier: 3, aliases: ['gamersgate'] },
  { id: 64, name: 'WinGameStore', tier: 3, aliases: ['wingamestore'] },
  { id: 42, name: 'IndieGala Store', tier: 3, aliases: ['indiegalastore', 'indiegala'] },
]

// Backwards-compatible Tier 1 list (Steam, Epic, EA, Microsoft)
export const TIER_1_SHOPS = INDIA_STORE_TIERS.filter((s) => s.tier === 1)
export const TIER_1_SHOP_IDS = new Set(TIER_1_SHOPS.map((s) => s.id))

// Best-price eligible shops (Tier 1 + Tier 2)
export const BEST_ELIGIBLE_SHOP_IDS = new Set(
  INDIA_STORE_TIERS.filter((s) => s.tier <= 2 && s.id != null).map((s) => s.id)
)

const BY_ID = new Map(
  INDIA_STORE_TIERS.filter((s) => s.id != null).map((s) => [s.id, s])
)

const BY_ALIAS = new Map()
for (const entry of INDIA_STORE_TIERS) {
  for (const alias of entry.aliases) {
    BY_ALIAS.set(alias, entry)
  }
}

function normalizeShopName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

function toMeta(entry) {
  if (!entry) {
    return {
      tier: null,
      allowlisted: false,
      bestEligible: false,
      isApproximate: false,
    }
  }
  return {
    tier: entry.tier,
    allowlisted: true,
    bestEligible: entry.tier <= 2,
    isApproximate: entry.tier >= 2,
  }
}

/**
 * Returns tier and display metadata for an ITAD shop.
 * Matches by numeric shopId first; falls back to normalized shopName
 * when shopId is missing or when matching ID-less entries like DLGamer.
 */
export function getIndiaStoreMeta(shopId, shopName = '') {
  const numId = shopId != null && shopId !== '' ? Number(shopId) : NaN
  if (Number.isFinite(numId) && numId > 0) {
    const byId = BY_ID.get(numId)
    if (byId) return toMeta(byId)
    // Only allow name fallback for ID-less entries (e.g. DLGamer) so other
    // regional GamesPlanet IDs (26 UK, 27 DE, 28 FR) stay strictly excluded.
    const norm = normalizeShopName(shopName)
    const byAlias = BY_ALIAS.get(norm)
    if (byAlias && byAlias.id == null) return toMeta(byAlias)
    return toMeta(null)
  }

  const norm = normalizeShopName(shopName)
  return toMeta(BY_ALIAS.get(norm) || null)
}

/**
 * Prefixes a formatted INR price with "≈" when the store uses converted pricing.
 */
export function formatIndiaStorePrice(formattedPrice, isApproximate) {
  if (!formattedPrice) return formattedPrice
  if (!isApproximate) return formattedPrice
  const str = String(formattedPrice)
  return str.startsWith('≈') ? str : `≈${str}`
}
