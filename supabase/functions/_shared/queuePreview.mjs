import { isInQuietHours, isSnoozed } from './telegramPrefs.mjs'

function normOwned(value = '') {
  return String(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim()
}

function matchesPlatform(setting, platform) {
  if (setting?.mode !== 'platform') return true
  const selected = Array.isArray(setting.platforms) ? setting.platforms : []
  const p = String(platform || '').toLowerCase()
  return selected.some((item) => p.includes(String(item || '').toLowerCase().replace('.io', '')))
}

function buildCandidates(window, endingHours = 6) {
  const candidates = []
  const start = window?.start_at ? new Date(window.start_at) : null
  const end = window?.end_at ? new Date(window.end_at) : null
  const hasStart = Boolean(start && Number.isFinite(start.getTime()))
  const hasEnd = Boolean(end && Number.isFinite(end.getTime()))

  if (hasStart) {
    candidates.push({ kind: 'day_before', target: new Date(start.getTime()) })
    if (hasEnd && end.getTime() - start.getTime() >= 72 * 3600 * 1000) {
      candidates.push({
        kind: 'mid_window',
        target: new Date(start.getTime() + (end.getTime() - start.getTime()) / 2),
      })
    }
  }
  if (hasEnd) {
    candidates.push({
      kind: 'ending_soon',
      target: new Date(end.getTime() - Number(endingHours || 6) * 3600 * 1000),
    })
  }
  return candidates
}

function isCandidateAlertDue({ kind, target, end, candidates, now }) {
  if (!target) return false
  const nowMs = now.getTime()
  const targetMs = target.getTime()
  if (!Number.isFinite(nowMs) || !Number.isFinite(targetMs) || nowMs < targetMs) return false
  if (end && Number.isFinite(end.getTime()) && nowMs >= end.getTime()) return false
  const due = (k) => {
    const c = candidates.find((x) => x.kind === k)
    return Boolean(c?.target && nowMs >= c.target.getTime())
  }
  if (kind === 'day_before' && (due('mid_window') || due('ending_soon'))) return false
  if (kind === 'mid_window' && due('ending_soon')) return false
  return true
}

/**
 * Pure, side-effect-free queue preview for Dev Bot `/queue` (DRY RUN).
 * Reads nothing, sends nothing, writes nothing.
 */
export function previewFreeGameAlertQueue({
  windows = [],
  connections = [],
  settings = [],
  library = [],
  wishlist = [],
  sentAlerts = [],
  dismissedRows = [],
  snoozes = [],
  now = new Date(),
} = {}) {
  const settingsByUser = new Map(settings.map((s) => [s.user_id, s]))
  const ownedByUser = new Map()
  for (const g of library) {
    if (!ownedByUser.has(g.user_id)) ownedByUser.set(g.user_id, new Set())
    ownedByUser.get(g.user_id).add(normOwned(g.title || g.normalized_title))
  }
  const wishByUser = new Map()
  for (const g of wishlist) {
    if (!wishByUser.has(g.user_id)) wishByUser.set(g.user_id, new Set())
    wishByUser.get(g.user_id).add(normOwned(g.title || g.normalized_title))
  }
  const sentKeys = new Set(
    sentAlerts.map((a) => `${a.user_id}|${a.game_key}|${new Date(a.window_start || '1970-01-01').toISOString()}|${a.alert_kind}`)
  )
  const dismissedKeys = new Set(
    dismissedRows.map((d) => `${d.user_id}|${d.game_key}|${new Date(d.window_start || '1970-01-01').toISOString()}`)
  )

  let totalDue = 0
  let deferredByQuietHours = 0
  let skippedBySnooze = 0
  const byKind = {}
  const examples = []

  for (const conn of connections) {
    if (!conn?.active) continue
    const setting = settingsByUser.get(conn.user_id) || {
      user_id: conn.user_id,
      enabled: true,
      mode: 'all',
      platforms: [],
      ending_hours: 6,
    }
    if (!setting.enabled) continue
    const owned = ownedByUser.get(conn.user_id) || new Set()
    const wished = wishByUser.get(conn.user_id) || new Set()

    for (const w of windows) {
      const titleNorm = normOwned(w.title || w.normalized_title)
      if (owned.has(titleNorm)) continue
      if (setting.mode === 'wishlist' && !wished.has(titleNorm)) continue
      if (!matchesPlatform(setting, w.platform)) continue

      const end = w.end_at ? new Date(w.end_at) : null
      const candidates = buildCandidates(w, setting.ending_hours)
      for (const c of candidates) {
        if (c.kind === 'day_before' && w.skip_first_alert) continue
        if (!isCandidateAlertDue({ kind: c.kind, target: c.target, end, candidates, now })) continue
        const ws = w.start_at
          ? new Date(w.start_at).toISOString()
          : w.end_at
            ? new Date(w.end_at).toISOString()
            : '1970-01-01T00:00:00.000Z'
        if (dismissedKeys.has(`${conn.user_id}|${w.game_key}|${ws}`)) continue
        if (sentKeys.has(`${conn.user_id}|${w.game_key}|${ws}|${c.kind}`)) continue

        if (isSnoozed(snoozes, conn.user_id, w.game_key, now)) {
          skippedBySnooze++
          break
        }
        if (setting.quiet_enabled && isInQuietHours(now, setting.timezone, setting.quiet_start, setting.quiet_end)) {
          deferredByQuietHours++
          break
        }

        totalDue++
        byKind[c.kind] = (byKind[c.kind] || 0) + 1
        if (examples.length < 5) {
          examples.push(`${w.title} (${c.kind})`)
        }
        break
      }
    }
  }

  return { totalDue, byKind, deferredByQuietHours, skippedBySnooze, examples }
}
