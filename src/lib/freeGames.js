/**
 * Shared helpers for Free Games (giveaways, countdowns, filtering, deduplication).
 * Used by FreeNow page, Home free games carousel/panels, and alert routines.
 */

const CLEAN_TITLE_PATTERNS = [
  /\s*\((?:Epic Games Store|Epic Games|Epic|Steam|GOG|itch\.io|Itch\.io|IndieGala|Amazon|Prime|EA Store|Mobile)\)/gi,
  /\s*\[(?:Epic Games Store|Epic Games|Epic|Steam|GOG|itch\.io|Itch\.io|IndieGala|Amazon|Prime|EA Store|Mobile)\]/gi,
  /\s*(?:-\s*)?Giveaway\b/gi,
  /\s*(?:-\s*)?Free Games? Bundle\b/gi,
  /\s*(?:-\s*)?Free Steam Key\b/gi,
  /\s*(?:-\s*)?Key Giveaway\b/gi,
]

export function cleanTitle(title) {
  if (!title || typeof title !== 'string') return ''
  let cleaned = title.trim()

  for (const pattern of CLEAN_TITLE_PATTERNS) {
    cleaned = cleaned.replace(pattern, '')
  }

  cleaned = cleaned.replace(/[\s\-_:–—()]+$/, '').trim()
  return cleaned || title.trim()
}

const META_QUEST_STORE_RE = /\b(?:meta\s*quest|oculus(?:\s*rift)?)\b/i

/**
 * Returns true when an item belongs to Meta Quest / Oculus based on store or platform fields
 * (never matches game titles so PC games like "Dragon Quest" are unaffected).
 */
export function isMetaQuestItem(item) {
  if (!item || typeof item !== 'object') return false
  const fields = [
    item.store,
    item.storeName,
    typeof item.shop === 'string' ? item.shop : item.shop?.name,
    item.platform,
    Array.isArray(item.platforms) ? item.platforms.join(' ') : item.platforms,
  ]
  const haystack = fields.filter(Boolean).join(' ')
  if (META_QUEST_STORE_RE.test(haystack)) return true
  if (Array.isArray(item.stores) && item.stores.length > 0) {
    const nonMeta = item.stores.filter(
      (s) => !META_QUEST_STORE_RE.test(String(s?.store || s?.name || ''))
    )
    if (nonMeta.length === 0) return true
  }
  return false
}

export function filterOutMetaQuest(items) {
  if (!Array.isArray(items)) return []
  return items.filter((item) => !isMetaQuestItem(item))
}

export function isMobile(item) {
  if (!item || typeof item !== 'object') return false
  if (item.isMobile) return true
  const platforms = String(item.platforms || item.platform || '').toLowerCase()
  const title = String(item.title || '').toLowerCase()
  return /(android|ios|mobile|iphone|ipad)/i.test(`${platforms} ${title}`)
}

function matchStoreFromText(text) {
  if (!text) return null
  if (text.includes('epic')) return 'Epic'
  if (text.includes('steam')) return 'Steam'
  if (text.includes('ea store') || text.includes('origin')) return 'EA Store'
  if (text.includes('gog')) return 'GOG'
  if (text.includes('itch')) return 'itch.io'
  if (text.includes('indiegala')) return 'IndieGala'
  if (text.includes('stove')) return 'STOVE'
  if (/\b(rift|oculus|meta|quest)\b/.test(text)) return 'Meta Quest'
  if (text.includes('amazon') || text.includes('prime')) return 'Prime/Amazon'
  if (text.includes('ubisoft') || text.includes('uplay')) return 'Ubisoft'
  return null
}

export function normalizeStore(item) {
  if (!item || typeof item !== 'object') return 'Other'
  if (item.namespace || item.source === 'Epic Games Store' || item._isEpicOfficial) return 'Epic'
  if (item.source === 'Steam') return 'Steam'

  const shopHaystack = [item.shop?.name, item.store]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  const shopMatch = matchStoreFromText(shopHaystack)
  if (shopMatch) return shopMatch

  const fallbackHaystack = [
    item.platforms,
    item.platform,
    item.title,
    item.open_giveaway_url,
    item.gamerpower_url,
    item.url,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  const fallbackMatch = matchStoreFromText(fallbackHaystack)
  if (fallbackMatch) return fallbackMatch

  if (item.steamAppId) return 'Steam'

  return 'Other'
}

export function parseEndDate(dateStr) {
  if (!dateStr || dateStr === 'N/A') return null
  if (dateStr instanceof Date) {
    const t = dateStr.getTime()
    return Number.isNaN(t) ? null : t
  }
  if (typeof dateStr === 'number') return Number.isNaN(dateStr) ? null : dateStr
  if (typeof dateStr !== 'string') return null
  const clean = dateStr.includes('T') ? dateStr : `${dateStr.replace(' ', 'T')}Z`
  const t = new Date(clean).getTime()
  return Number.isNaN(t) ? null : t
}

const SIX_HOURS_MS = 6 * 3600000
const FORTY_EIGHT_HOURS_MS = 48 * 3600000

export function getTimeTone(endDate, now = Date.now()) {
  const endMs = parseEndDate(endDate)
  if (endMs == null) return 'none'
  const diff = endMs - now
  if (diff > FORTY_EIGHT_HOURS_MS) return 'calm'
  if (diff >= SIX_HOURS_MS) return 'soon'
  return 'urgent'
}

export function isActive(item, now = Date.now()) {
  if (!item || typeof item !== 'object') return false
  if (item.status && /expired|ended/i.test(item.status)) return false

  const endMs = parseEndDate(item.end_date || item.endDate || item.expiry)
  if (endMs == null) return true

  return endMs > now
}

export function formatTimeLeft(endDate, now = Date.now()) {
  const endMs = parseEndDate(endDate)
  if (endMs == null) {
    return { text: 'Time TBA', urgent: false, isEndsToday: false, isTba: true }
  }

  const diff = endMs - now
  if (diff <= 0) {
    return { text: 'Ended', urgent: true, isEndsToday: false, isTba: false }
  }

  const hoursTotal = Math.floor(diff / 3600000)
  if (hoursTotal < 12) {
    return { text: 'Ends today', urgent: true, isEndsToday: true, isTba: false }
  }

  if (hoursTotal < 24) {
    return { text: `${hoursTotal}h left`, urgent: true, isEndsToday: false, isTba: false }
  }

  const days = Math.floor(diff / 86400000)
  const remHours = Math.floor((diff % 86400000) / 3600000)
  return {
    text: `${days}d ${remHours}h left`,
    urgent: false,
    isEndsToday: false,
    isTba: false,
  }
}

export function formatStartsIn(startDate, now = Date.now()) {
  if (!startDate) return 'Coming soon'
  const startMs = parseEndDate(startDate)
  if (!startMs) return 'Coming soon'
  const diff = startMs - now
  if (diff <= 0) return ''

  const days = Math.floor(diff / 86400000)
  const hours = Math.floor((diff % 86400000) / 3600000)

  if (days > 0) return `Starts in ${days}d ${hours}h`
  if (hours > 0) return `Starts in ${hours}h`
  return 'Starts in <1h'
}

/**
 * Filters out upcoming giveaways that have already started (startDate <= now)
 * or are already live in Free Now on the same store (normalized title + store).
 * Real releases (type !== 'giveaway') and undated giveaways are kept.
 */
export function filterUpcomingGiveaways(
  upcomingItems = [],
  { liveFreeGames = [], now = Date.now() } = {}
) {
  if (!Array.isArray(upcomingItems) || upcomingItems.length === 0) return []

  const liveKeys = new Set()
  for (const game of Array.isArray(liveFreeGames) ? liveFreeGames : []) {
    if (!game || typeof game !== 'object') continue
    const key = dedupeKey(cleanTitle(game.title || game.name || ''))
    if (!key) continue
    const store = normalizeStore(game)
    liveKeys.add(`${key}|${store}`)
  }

  return upcomingItems.filter((item) => {
    if (!item || typeof item !== 'object') return false
    if (item.type && item.type !== 'giveaway') return true

    if (item.startDate) {
      const startMs = Date.parse(item.startDate)
      if (Number.isFinite(startMs) && startMs <= now) {
        return false
      }
    }

    const key = dedupeKey(cleanTitle(item.title || item.name || ''))
    if (key) {
      const store = normalizeStore(item)
      if (liveKeys.has(`${key}|${store}`)) {
        return false
      }
    }

    return true
  })
}

export function parseWorthUsd(worth) {
  if (worth == null) return 0
  if (typeof worth === 'number') return Number.isNaN(worth) ? 0 : worth
  const match = String(worth).match(/[\d.]+/)
  return match ? parseFloat(match[0]) || 0 : 0
}

const INR_WHOLE_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const INR_PAISE_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const SAFE_ROMAN_NUMERALS = [
  [/\bviii\b/g, '8'],
  [/\bvii\b/g, '7'],
  [/\biii\b/g, '3'],
  [/\biv\b/g, '4'],
  [/\bix\b/g, '9'],
  [/\bvi\b/g, '6'],
  [/\bii\b/g, '2'],
]

/**
 * Dedupe key for free-game and coming-soon titles.
 * Preserves ambiguous single-letter numerals (i, v, x) and drops standalone
 * "part" only when immediately followed by a digit token.
 */
export function dedupeKey(title) {
  if (!title || typeof title !== 'string') return ''
  const plainNormalized = title
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!plainNormalized) return ''

  let normalized = plainNormalized
  for (const [pattern, digit] of SAFE_ROMAN_NUMERALS) {
    normalized = normalized.replace(pattern, digit)
  }
  normalized = normalized
    .replace(/\bpart\s+(?=\d+\b)/g, '')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || plainNormalized
}

const ROMAN_NUMERALS = [
  [/\bviii\b/g, '8'],
  [/\bvii\b/g, '7'],
  [/\biii\b/g, '3'],
  [/\biv\b/g, '4'],
  [/\bix\b/g, '9'],
  [/\bvi\b/g, '6'],
  [/\bii\b/g, '2'],
  [/\bx\b/g, '10'],
  [/\bv\b/g, '5'],
  [/\bi\b/g, '1'],
]

/**
 * Merge-key function used ONLY for deduplicating free game entries.
 * Lowercase, strip accents and ™®, replace standalone roman numerals I to X with digits,
 * remove punctuation, drop "the", collapse spaces.
 * IMPORTANT: Does not modify the existing titleKey / normalized_title logic.
 */
export function freeGameMergeKey(title) {
  if (!title || typeof title !== 'string') return ''
  let cleaned = cleanTitle(title).toLowerCase()
  // Strip accents
  cleaned = cleaned.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  // Strip trademarks and copyright symbols
  cleaned = cleaned.replace(/[™®©]/g, '')
  // Replace standalone roman numerals I to X with digits
  for (const [pattern, digit] of ROMAN_NUMERALS) {
    cleaned = cleaned.replace(pattern, digit)
  }
  // Remove punctuation (replace with spaces so words don't glue)
  cleaned = cleaned.replace(/[^\w\s]/g, ' ')
  // Drop standalone word "the"
  cleaned = cleaned.replace(/\bthe\b/g, ' ')
  // Collapse whitespace
  return cleaned.replace(/\s+/g, ' ').trim()
}

export function isOfficialStoreSource(item) {
  if (!item || typeof item !== 'object') return false
  if (item._isItad || item._isEpicOfficial) return true
  if (item.namespace || (item.slug && item.startDate)) return true
  if (item.source === 'Epic Games Store' || item.source === 'Steam' || item.source === 'GOG') return true
  if (item.steamAppId) return true

  const url = item.open_giveaway_url || item.url || ''
  if (
    url.includes('store.epicgames.com') ||
    url.includes('store.steampowered.com') ||
    url.includes('gog.com')
  ) {
    return true
  }
  return false
}

export function formatWorthInr(worth, usdToInrRate = null) {
  if (worth == null) return null

  if (typeof worth === 'object') {
    const currency = worth.currency || 'INR'
    if (currency === 'INR') {
      const val = Number(worth.amount)
      if (!Number.isFinite(val) || val <= 0) return null
      const hasPaise = Math.abs(val - Math.trunc(val)) > 0.001
      return hasPaise ? INR_PAISE_FORMATTER.format(val) : INR_WHOLE_FORMATTER.format(val)
    }
    if (currency === 'USD') {
      const usd = parseWorthUsd(worth.amount)
      if (usd <= 0 || !Number.isFinite(Number(usdToInrRate)) || Number(usdToInrRate) <= 0) return null
      const rawInr = usd * Number(usdToInrRate)
      const rounded = rawInr < 1000 ? Math.round(rawInr) : Math.round(rawInr / 5) * 5
      return rounded > 0 ? `≈ ${INR_WHOLE_FORMATTER.format(rounded)}` : null
    }
    return null
  }

  if (typeof worth === 'string') {
    const trimmed = worth.trim()
    if (!trimmed || /^n\/a$/i.test(trimmed)) return null
    const isUsdString = trimmed.includes('$') || /\busd\b/i.test(trimmed)
    if (!isUsdString) {
      const val = parseWorthUsd(trimmed)
      if (!Number.isFinite(val) || val <= 0) return null
      const hasPaise = Math.abs(val - Math.trunc(val)) > 0.001
      return hasPaise ? INR_PAISE_FORMATTER.format(val) : INR_WHOLE_FORMATTER.format(val)
    }
    const usd = parseWorthUsd(trimmed)
    if (usd <= 0 || !Number.isFinite(Number(usdToInrRate)) || Number(usdToInrRate) <= 0) return null
    const rawInr = usd * Number(usdToInrRate)
    const rounded = rawInr < 1000 ? Math.round(rawInr) : Math.round(rawInr / 5) * 5
    return rounded > 0 ? `≈ ${INR_WHOLE_FORMATTER.format(rounded)}` : null
  }

  if (typeof worth === 'number') {
    if (!Number.isFinite(worth) || worth <= 0) return null
    const hasPaise = Math.abs(worth - Math.trunc(worth)) > 0.001
    return hasPaise ? INR_PAISE_FORMATTER.format(worth) : INR_WHOLE_FORMATTER.format(worth)
  }

  return null
}

export function normalizeItadFreeItem(item) {
  if (!item || typeof item !== 'object') return null
  const shopName = item.shop?.name || ''
  const isSteamShop = shopName.toLowerCase().includes('steam')
  const steamUrl = isSteamShop && item.steamAppId ? `https://store.steampowered.com/app/${item.steamAppId}` : ''
  const steamImage = item.steamAppId
    ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${item.steamAppId}/header.jpg`
    : ''
  const image = item.image || steamImage || ''
  const regular = Number(item.regular || 0)

  const worth = regular > 0 ? {
    amount: regular,
    currency: 'INR',
    source: shopName || 'Epic Game Store',
  } : null

  return {
    id: item.itadId || item.id,
    title: cleanTitle(item.title),
    platforms: shopName ? `PC, ${shopName}` : 'PC',
    store: shopName,
    image,
    thumbnail: image,
    end_date: item.expiry || null,
    endDate: item.expiry || null,
    steamAppId: item.steamAppId || null,
    worthInr: regular > 0 ? regular : 0,
    worth,
    open_giveaway_url: isSteamShop ? (steamUrl || item.url || '') : (item.url || ''),
    url: item.url || '',
    type: item.type || 'Game',
    _isItad: true,
  }
}

function getOfficialClaimUrl(item) {
  if (!item || typeof item !== 'object') return ''
  if (item.slug && !/^[0-9a-f-]{30,}$/i.test(item.slug) && (item.namespace || (item.image && item.image.includes('epicgames.com')))) {
    return `https://store.epicgames.com/p/${item.slug}`
  }
  if (item.steamAppId && normalizeStore(item) === 'Steam') {
    return `https://store.steampowered.com/app/${item.steamAppId}`
  }
  return ''
}

function pickBestClaimUrl(chosen, dropped) {
  const officialChosen = getOfficialClaimUrl(chosen)
  if (officialChosen) return officialChosen
  const officialDropped = getOfficialClaimUrl(dropped)
  if (officialDropped) return officialDropped

  return (
    chosen.open_giveaway_url ||
    chosen.url ||
    chosen.gamerpower_url ||
    dropped.open_giveaway_url ||
    dropped.url ||
    dropped.gamerpower_url ||
    ''
  )
}

function pickNicerTitle(titleA, titleB) {
  if (!titleA) return titleB || ''
  if (!titleB) return titleA
  if (titleA.length !== titleB.length) {
    return titleA.length > titleB.length ? titleA : titleB
  }
  const aHasDigit = /\d/.test(titleA)
  const bHasDigit = /\d/.test(titleB)
  if (aHasDigit !== bHasDigit) {
    return aHasDigit ? titleA : titleB
  }
  return titleA
}

const EDITION_MERGE_WINDOW_MS = 3 * 60 * 60 * 1000

function stripEditionSubtitle(title) {
  if (!title || typeof title !== 'string') return ''
  return title.replace(/:\s+[^:]+?\bedition$/i, '').trim()
}

function getItadInrWorth(item) {
  if (!item || typeof item !== 'object' || !item._isItad) return null
  const amount = Number(item.worthInr || item.regular || (item.worth?.currency === 'INR' ? item.worth.amount : 0) || 0)
  if (!Number.isFinite(amount) || amount <= 0) return null
  return {
    amount,
    worth: item.worth?.currency === 'INR'
      ? item.worth
      : { amount, currency: 'INR', source: item.store || item.shop?.name || 'ITAD' },
  }
}

export function dedupe(items = [], { log = false } = {}) {
  if (!Array.isArray(items)) return []

  const map = new Map()
  const metaByKey = new Map()

  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const title = cleanTitle(item.title)
    if (!title) continue

    const mergeKey = dedupeKey(title)
    const baseTitle = stripEditionSubtitle(title)
    const baseKey = baseTitle && baseTitle !== title ? dedupeKey(baseTitle) : mergeKey
    const store = normalizeStore(item)
    let targetKey = `${mergeKey}::${store}`

    const officialUrl = getOfficialClaimUrl(item)
    const worthInr = Number(
      item.worthInr ||
      (item._isItad ? item.regular : 0) ||
      (item.worth?.currency === 'INR' ? item.worth.amount : 0) ||
      0
    )

    const initialWorth = item.worth?.currency === 'INR'
      ? item.worth
      : (worthInr > 0
        ? { amount: worthInr, currency: 'INR', source: store || 'Official' }
        : (parseWorthUsd(item.worth) > 0 ? item.worth : null))

    const normalizedItem = {
      ...item,
      title,
      store: item.store || store,
      isMobile: isMobile(item),
      worthInr,
      worth: initialWorth,
      open_giveaway_url: officialUrl || item.open_giveaway_url || item.url || item.gamerpower_url || '',
    }

    const itemItadInr = getItadInrWorth(normalizedItem)
    const itemEndMs = parseEndDate(normalizedItem.end_date || normalizedItem.endDate || normalizedItem.expiry)

    if (!map.has(targetKey)) {
      let matchedKey = null
      if (itemEndMs != null) {
        for (const [key, entry] of map.entries()) {
          const meta = metaByKey.get(key)
          if (!meta || meta.store !== store) continue
          const isEditionMatch =
            (meta.baseKey && meta.baseKey === mergeKey) ||
            (baseKey && meta.mergeKey === baseKey)
          if (!isEditionMatch) continue
          const entryEndMs = parseEndDate(entry.end_date || entry.endDate || entry.expiry)
          if (entryEndMs != null && Math.abs(entryEndMs - itemEndMs) <= EDITION_MERGE_WINDOW_MS) {
            matchedKey = key
            break
          }
        }
      }

      if (!matchedKey) {
        map.set(targetKey, normalizedItem)
        metaByKey.set(targetKey, {
          store,
          mergeKey,
          baseKey,
          itadInr: itemItadInr,
        })
        continue
      }
      targetKey = matchedKey
    }

    const existing = map.get(targetKey)
    const existingMeta = metaByKey.get(targetKey)
    const isItemOfficial = isOfficialStoreSource(normalizedItem)
    const isExistingOfficial = isOfficialStoreSource(existing)

    let chosen = existing
    let dropped = normalizedItem
    let reason = ''

    if (isItemOfficial && !isExistingOfficial) {
      chosen = normalizedItem
      dropped = existing
      reason = 'official store source'
    } else if (isExistingOfficial && !isItemOfficial) {
      chosen = existing
      dropped = normalizedItem
      reason = 'official store source'
    } else {
      // Both official or neither official: compare end times (earlier is safer)
      const existingEnd = parseEndDate(existing.end_date || existing.endDate || existing.expiry)
      const itemEnd = parseEndDate(normalizedItem.end_date || normalizedItem.endDate || normalizedItem.expiry)

      if (itemEnd != null && existingEnd != null) {
        if (itemEnd < existingEnd) {
          chosen = normalizedItem
          dropped = existing
          reason = `earlier end time (${normalizedItem.end_date || normalizedItem.endDate} vs ${existing.end_date || existing.endDate})`
        } else {
          chosen = existing
          dropped = normalizedItem
          reason = `earlier end time (${existing.end_date || existing.endDate} vs ${normalizedItem.end_date || normalizedItem.endDate})`
        }
      } else if (itemEnd != null && existingEnd == null) {
        chosen = normalizedItem
        dropped = existing
        reason = 'known earlier end time vs TBA'
      } else if (existingEnd != null && itemEnd == null) {
        chosen = existing
        dropped = normalizedItem
        reason = 'known earlier end time vs TBA'
      } else {
        chosen = existing
        dropped = normalizedItem
        reason = 'earlier entry preserved'
      }
    }

    if (log && import.meta.env?.DEV) {
      console.log(`[freeGames:dedupe] Kept "${chosen.title}" (${reason}), merged/dropped "${dropped.title}"`)
    }

    // Earliest non-null end time
    const chosenEnd = parseEndDate(chosen.end_date || chosen.endDate || chosen.expiry)
    const droppedEnd = parseEndDate(dropped.end_date || dropped.endDate || dropped.expiry)
    let bestEnd = chosen.end_date || chosen.endDate || chosen.expiry || null
    if (droppedEnd != null && (chosenEnd == null || droppedEnd < chosenEnd)) {
      bestEnd = dropped.end_date || dropped.endDate || dropped.expiry
    }

    // Best image: prefer chosen's assets, high-res image
    const bestImage = chosen.image || chosen.thumbnail || dropped.image || dropped.thumbnail || ''
    const bestThumb = chosen.thumbnail || chosen.image || dropped.thumbnail || dropped.image || ''

    // Pick best claim URL
    const bestUrl = pickBestClaimUrl(chosen, dropped)

    // Best worth in INR: a real INR store price from ITAD always beats a converted USD value
    const bestItadInr = existingMeta?.itadInr || itemItadInr
    const chosenWorthInr = Number(chosen.worthInr || (chosen.worth?.currency === 'INR' ? chosen.worth.amount : 0) || 0)
    const droppedWorthInr = Number(dropped.worthInr || (dropped.worth?.currency === 'INR' ? dropped.worth.amount : 0) || 0)
    const bestWorthInr = bestItadInr
      ? bestItadInr.amount
      : (chosenWorthInr > 0 ? chosenWorthInr : droppedWorthInr)
    const bestWorth = bestItadInr
      ? bestItadInr.worth
      : (chosen.worth?.currency === 'INR'
        ? chosen.worth
        : (dropped.worth?.currency === 'INR'
          ? dropped.worth
          : (bestWorthInr > 0
            ? { amount: bestWorthInr, currency: 'INR', source: chosen.store || dropped.store || 'ITAD' }
            : (parseWorthUsd(chosen.worth) > 0 ? chosen.worth : (parseWorthUsd(dropped.worth) > 0 ? dropped.worth : null)))))

    map.set(targetKey, {
      ...dropped,
      ...chosen,
      title: pickNicerTitle(chosen.title, dropped.title),
      store: chosen.store || dropped.store || store,
      isMobile: Boolean(chosen.isMobile || dropped.isMobile),
      type: chosen.type || dropped.type || 'Game',
      image: bestImage,
      thumbnail: bestThumb,
      open_giveaway_url: bestUrl,
      worthInr: bestWorthInr,
      worth: bestWorth,
      steamAppId: chosen.steamAppId || dropped.steamAppId || null,
      platforms: chosen.platforms || dropped.platforms || '',
      platform: chosen.platform || dropped.platform || '',
      end_date: bestEnd,
      endDate: bestEnd,
    })
    metaByKey.set(targetKey, {
      store,
      mergeKey: existingMeta?.mergeKey || mergeKey,
      baseKey: existingMeta?.baseKey || baseKey,
      itadInr: bestItadInr,
    })
  }

  return Array.from(map.values())
}

export function mergeFreeSources({
  epicItems = [],
  gamerPowerItems = [],
  itadFreeItems = [],
  now = Date.now(),
} = {}) {
  const normalizedItad = (Array.isArray(itadFreeItems) ? itadFreeItems : [])
    .map(normalizeItadFreeItem)
    .filter(Boolean)

  const combined = dedupe([
    ...(Array.isArray(gamerPowerItems) ? gamerPowerItems : []),
    ...(Array.isArray(epicItems) ? epicItems : []),
    ...normalizedItad,
  ])

  const filtered = combined.filter((item) => !isMobile(item) && isActive(item, now))
  return sortFreeGames(filtered, 'ending', now)
}

export function sortFreeGames(items = [], sortKey = 'ending', now = Date.now()) {
  const list = [...items]

  if (sortKey === 'value') {
    return list.sort((a, b) => Number(b.worthInr || 0) - Number(a.worthInr || 0))
  }

  if (sortKey === 'recent') {
    return list.sort((a, b) => {
      const idA = Number(a.id) || 0
      const idB = Number(b.id) || 0
      return idB - idA
    })
  }

  return list.sort((a, b) => {
    const endA = parseEndDate(a.end_date || a.endDate || a.expiry)
    const endB = parseEndDate(b.end_date || b.endDate || b.expiry)
    const valA = endA != null && endA > now ? endA : Infinity
    const valB = endB != null && endB > now ? endB : Infinity
    return valA - valB
  })
}

export function parseFreeParams(search = '') {
  const query = search.startsWith('?') ? search.slice(1) : search
  const params = new URLSearchParams(query)

  const rawTab = (params.get('tab') || 'claim').toLowerCase()
  const tab = ['claim', 'coming', 'always'].includes(rawTab) ? rawTab : 'claim'

  const rawStore = (params.get('store') || 'all').toLowerCase()
  const store = rawStore || 'all'

  const rawSort = (params.get('sort') || 'ending').toLowerCase()
  const sort = ['ending', 'value', 'recent'].includes(rawSort) ? rawSort : 'ending'

  return { tab, store, sort }
}

export function serializeFreeParams({ tab = 'claim', store = 'all', sort = 'ending' } = {}) {
  const params = new URLSearchParams()
  if (tab && tab !== 'claim') params.set('tab', tab)
  if (store && store !== 'all') params.set('store', store)
  if (sort && sort !== 'ending') params.set('sort', sort)

  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

export const FREE_PAGE_SIZE = 10

function parsePositivePage(val) {
  const n = Number.parseInt(String(val || '1'), 10)
  return Number.isFinite(n) && n >= 1 ? n : 1
}

export function paginateFreeItems(items = [], page = 1, pageSize = FREE_PAGE_SIZE) {
  const safeList = Array.isArray(items) ? items : []
  const totalItems = safeList.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(totalPages, Math.max(1, parsePositivePage(page)))
  const start = (safePage - 1) * pageSize
  return {
    items: safeList.slice(start, start + pageSize),
    currentPage: safePage,
    totalPages,
    totalItems,
    pageSize,
  }
}

export function computeAlwaysFreeGenres(games = []) {
  const counts = new Map()
  for (const g of Array.isArray(games) ? games : []) {
    const genre = String(g?.genre || '').trim()
    if (!genre) continue
    counts.set(genre, (counts.get(genre) || 0) + 1)
  }
  const options = Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([genre, count]) => ({
      value: genre,
      label: genre,
      count,
    }))
  return [{ value: 'all', label: 'All genres', count: Array.isArray(games) ? games.length : 0 }, ...options]
}

export function filterAndSortAlwaysFree(
  games = [],
  { search = '', genre = 'all', platform = 'all', sort = 'newest' } = {}
) {
  let list = Array.isArray(games) ? [...games] : []

  if (platform && platform !== 'all') {
    list = list.filter((g) => {
      const p = String(g?.platform || '').toLowerCase()
      return platform === 'browser' ? p.includes('web browser') : p.includes('pc')
    })
  }

  const q = String(search || '').trim().toLowerCase()
  if (q) {
    list = list.filter((g) => String(g?.title || '').toLowerCase().includes(q))
  }

  if (genre && genre !== 'all') {
    const target = genre.toLowerCase()
    list = list.filter((g) => String(g?.genre || '').toLowerCase() === target)
  }

  if (sort === 'az') {
    list.sort((a, b) => String(a?.title || '').localeCompare(String(b?.title || '')))
  } else if (sort === 'za') {
    list.sort((a, b) => String(b?.title || '').localeCompare(String(a?.title || '')))
  } else {
    list.sort((a, b) => (Number(b?.id) || 0) - (Number(a?.id) || 0))
  }

  return list
}

export function parseFreePageParams(search = '') {
  const query = search.startsWith('?') ? search.slice(1) : search
  const params = new URLSearchParams(query)

  const rawTab = (params.get('tab') || 'claim').toLowerCase()
  const tab = ['claim', 'coming', 'always'].includes(rawTab) ? rawTab : 'claim'

  const rawType = (params.get('type') || 'games').toLowerCase()
  const claimType = ['games', 'dlc', 'early'].includes(rawType) ? rawType : 'games'

  const store = (params.get('store') || 'all').toLowerCase() || 'all'
  const rawSort = (params.get('sort') || 'ending').toLowerCase()
  const sort = ['ending', 'value', 'recent'].includes(rawSort) ? rawSort : 'ending'

  const rawAlwaysSort = (params.get('alwaysSort') || 'newest').toLowerCase()
  const alwaysSort = ['newest', 'az', 'za'].includes(rawAlwaysSort) ? rawAlwaysSort : 'newest'

  const rawPlatform = (params.get('platform') || 'all').toLowerCase()
  const alwaysPlatform = ['all', 'pc', 'browser'].includes(rawPlatform) ? rawPlatform : 'all'

  return {
    tab,
    claimType,
    store,
    sort,
    gamesPage: parsePositivePage(params.get('gamesPage')),
    dlcPage: parsePositivePage(params.get('dlcPage')),
    earlyPage: parsePositivePage(params.get('earlyPage')),
    comingPage: parsePositivePage(params.get('comingPage')),
    alwaysPage: parsePositivePage(params.get('alwaysPage')),
    alwaysSearch: params.get('q') || '',
    alwaysGenre: params.get('genre') || 'all',
    alwaysPlatform,
    alwaysSort,
  }
}

export function serializeFreePageParams(state = {}) {
  const params = new URLSearchParams()
  if (state.tab && state.tab !== 'claim') params.set('tab', state.tab)
  if (state.claimType && state.claimType !== 'games') params.set('type', state.claimType)
  if (state.store && state.store !== 'all') params.set('store', state.store)
  if (state.sort && state.sort !== 'ending') params.set('sort', state.sort)
  if (state.gamesPage > 1) params.set('gamesPage', String(state.gamesPage))
  if (state.dlcPage > 1) params.set('dlcPage', String(state.dlcPage))
  if (state.earlyPage > 1) params.set('earlyPage', String(state.earlyPage))
  if (state.comingPage > 1) params.set('comingPage', String(state.comingPage))
  if (state.alwaysPage > 1) params.set('alwaysPage', String(state.alwaysPage))
  if (state.alwaysSearch && state.alwaysSearch.trim()) params.set('q', state.alwaysSearch.trim())
  if (state.alwaysGenre && state.alwaysGenre !== 'all') params.set('genre', state.alwaysGenre)
  if (state.alwaysPlatform && state.alwaysPlatform !== 'all') params.set('platform', state.alwaysPlatform)
  if (state.alwaysSort && state.alwaysSort !== 'newest') params.set('alwaysSort', state.alwaysSort)

  const qs = params.toString()
  return qs ? `?${qs}` : ''
}
