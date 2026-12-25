export function buildDbWindowsPayload(windows) {
  return (Array.isArray(windows) ? windows : []).map((w) => ({
    game_key: w.game_key,
    title: w.title,
    normalized_title: w.normalized_title,
    platform: w.platform,
    source: w.source,
    start_at: w.start_at,
    end_at: w.end_at,
    skip_first_alert: Boolean(w.skipFirstAlert),
    link: w.link,
    image: w.image,
    updated_at: w.updated_at,
  }))
}

export function buildEffectiveSettings(activeConnections, settings) {
  const settingsByUser = new Map((Array.isArray(settings) ? settings : []).map((item) => [item.user_id, item]))
  return (Array.isArray(activeConnections) ? activeConnections : []).map((connection) => {
    const existing = settingsByUser.get(connection.user_id)
    if (existing) return existing
    return {
      user_id: connection.user_id,
      enabled: true,
      mode: 'all',
      platforms: [],
      ending_hours: 6,
      alert_sensitivity: 'good',
    }
  })
}

export function buildActionTokenRows({
  userId,
  window,
  windowStart,
  expiresAt,
  claimToken,
  dismissToken,
}) {
  const baseRow = {
    user_id: userId,
    game_key: window.game_key,
    window_start: windowStart,
    title: window.title,
    platform: window.platform || '',
    image: window.image || null,
    source: window.source || window.store || null,
    expires_at: expiresAt,
  }
  return [
    { ...baseRow, token: claimToken, action: 'claim' },
    { ...baseRow, token: dismissToken, action: 'dismiss' },
  ]
}

export function collectUniqueWishlistTitles({
  wishlistRows,
  activeUserIds,
  effectiveSettings,
  ownedTitlesByUser,
  normalizeTitle,
  shouldSendWishlistDealForUser,
  isConsoleGame,
}) {
  const uniqueTitlesByNorm = new Map()
  for (const game of wishlistRows || []) {
    if (!activeUserIds.has(game.user_id)) continue
    const userOwned = ownedTitlesByUser.get(game.user_id) || new Set()
    const setting = effectiveSettings.find((item) => item.user_id === game.user_id)
    if (!shouldSendWishlistDealForUser({ setting, game, ownedTitles: userOwned })) continue
    if (isConsoleGame(game.platform)) continue
    const norm = normalizeTitle(game.normalized_title || game.title)
    if (!uniqueTitlesByNorm.has(norm)) {
      uniqueTitlesByNorm.set(norm, game.title)
    }
  }
  return uniqueTitlesByNorm
}

export function adaptDealForWishlistAlert(deal) {
  return {
    isFree: deal.price === 0 || Number(deal.cut) >= 100,
    salePrice: deal.price,
    price: deal.price,
    savings: deal.cut,
    lowestPrice: deal.historyLow,
  }
}
