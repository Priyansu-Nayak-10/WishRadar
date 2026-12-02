import { useCallback, useState } from 'react'

const FALLBACK_COLORS = [
  '#1A2C47',
  '#26234A',
  '#1C383B',
  '#3B253A',
  '#2B3322',
  '#3A2B1D',
]

/**
 * Computes a deterministic solid background colour and 1-2 character initials
 * for a card when all image candidates fail or are unavailable (step c).
 */
export function getTitleFallbackStyle(title = '') {
  const str = String(title || 'Game')
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  }
  const bg = FALLBACK_COLORS[hash % FALLBACK_COLORS.length]
  const words = str.trim().split(/\s+/).filter(Boolean)
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : str.trim().slice(0, 2).toUpperCase() || 'G'
  return { bg, initials }
}

/**
 * Builds the ordered image priority chain for full-bleed 2:3 cards:
 *   a) Steam 600x900 portrait library art when a Steam App ID is available
 *   b) Best available deal / ITAD / metadata image, then Steam header.jpg fallback
 *   c) Solid initials tile (handled when candidates are exhausted)
 */
export function buildCardImageCandidates({ steamAppId, image } = {}) {
  const list = []
  const seen = new Set()
  const pushUnique = (src, source) => {
    if (!src || typeof src !== 'string') return
    const trimmed = src.trim()
    if (!trimmed || seen.has(trimmed)) return
    seen.add(trimmed)
    list.push({ src: trimmed, source })
  }

  const appId = steamAppId != null ? String(steamAppId).trim() : ''
  const hasValidSteamId = Boolean(appId && appId !== '0' && appId !== 'null' && appId !== 'undefined')

  if (hasValidSteamId) {
    pushUnique(
      `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`,
      'steam-portrait'
    )
  }

  if (image && typeof image === 'string' && image.trim()) {
    pushUnique(image, 'metadata-image')
  }

  if (hasValidSteamId) {
    pushUnique(
      `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`,
      'steam-header'
    )
  }

  return list
}

/**
 * Advances through image candidates on load error until one succeeds or all
 * candidates are exhausted (falling back to the solid initials tile).
 */
export function useCardImage(candidates = [], resetKey = '') {
  const [state, setState] = useState({ resetKey, idx: 0 })

  const candidateIdx = state.resetKey === resetKey ? state.idx : 0

  const handleImageError = useCallback(() => {
    setState((prev) => ({
      resetKey,
      idx: (prev.resetKey === resetKey ? prev.idx : 0) + 1,
    }))
  }, [resetKey])

  const currentCandidate = candidates[candidateIdx] || null
  return { currentCandidate, candidateIdx, handleImageError }
}
