import { titleKey } from './wishlistAlerts.js'

export function toDatabaseRow(game, listType, userId) {
  const title = game?.title || game?.name || ''
  return {
    user_id: userId,
    list_type: listType,
    title,
    platform: game?.platform || '',
    image: game?.image || game?.background_image || game?.thumbnail || '',
    notes: game?.notes || '',
    source: game?.source || '',
    source_id: game?.sourceId || game?.source_id || '',
    notify: game?.notify !== false,
  }
}

export function mergeSavedGames(localGames, databaseRows, listType, keepLocalOnly = true) {
  const localMap = new Map()

  if (Array.isArray(localGames)) {
    for (const game of localGames) {
      if (!game) continue
      const title = game.title || game.name
      if (!title) continue
      localMap.set(titleKey(title), { ...game, title, notify: game.notify !== false })
    }
  }

  const merged = keepLocalOnly ? new Map(localMap) : new Map()

  if (Array.isArray(databaseRows)) {
    for (const row of databaseRows) {
      if (!row || row.list_type !== listType || !row.title) continue
      const key = titleKey(row.title)
      const existing = localMap.get(key)
      merged.set(key, {
        title: row.title,
        platform: row.platform || '',
        image: row.image || '',
        notes: row.notes || '',
        source: row.source || '',
        sourceId: row.source_id || '',
        notify: row.notify !== false,
        lastAlertedAt: row.last_alerted_at || null,
        lastAlertedDiscount: row.last_alerted_discount ?? null,
        lastAlertedPrice: row.last_alerted_price ?? null,
        addedAt: existing?.addedAt || (row.created_at ? new Date(row.created_at).getTime() : undefined),
      })
    }
  }

  return [...merged.values()]
}

export function computeSyncedListUpdate({ currentGames = [], updater, listType, ownedGames = [] }) {
  const base = Array.isArray(currentGames) ? currentGames : []
  let nextGames = typeof updater === 'function' ? updater(base) : updater
  if (!Array.isArray(nextGames)) nextGames = []

  if (listType === 'wishlist') {
    const ownedKeys = new Set(
      (Array.isArray(ownedGames) ? ownedGames : [])
        .map((g) => titleKey(g?.title || g?.name))
        .filter(Boolean)
    )
    nextGames = nextGames.filter((g) => !ownedKeys.has(titleKey(g?.title || g?.name)))
  }

  return nextGames
}

export async function syncListDiffToSupabase({
  supabase,
  userId,
  listType,
  currentGames = [],
  nextGames = [],
}) {
  if (!supabase || !userId) return { ok: true }

  const currentKeys = new Set(
    (Array.isArray(currentGames) ? currentGames : [])
      .map((game) => titleKey(game?.title || game?.name))
      .filter(Boolean)
  )
  const nextKeys = new Set(
    (Array.isArray(nextGames) ? nextGames : [])
      .map((game) => titleKey(game?.title || game?.name))
      .filter(Boolean)
  )
  const removedKeys = [...currentKeys].filter((key) => !nextKeys.has(key))

  if (nextGames.length > 0) {
    const rows = nextGames.map((game) => toDatabaseRow(game, listType, userId))
    const { error } = await supabase
      .from('saved_games')
      .upsert(rows, { onConflict: 'user_id,list_type,title_key' })
    if (error) throw error
  }

  for (const removedKey of removedKeys) {
    const { error } = await supabase
      .from('saved_games')
      .delete()
      .eq('user_id', userId)
      .eq('list_type', listType)
      .eq('title_key', removedKey)
    if (error) throw error
  }

  return { ok: true }
}
