import React, { useState, useEffect } from 'react'
import { loadSnapshot } from '../lib/snapshots'
import { cleanTitle, normalizeStore, parseEndDate } from '../lib/freeGames'

/**
 * Formats milliseconds remaining into "Ends in Xd Yh Zm"
 */
function formatLiveCountdown(diffMs) {
  if (diffMs <= 0) return 'Ended'
  const days = Math.floor(diffMs / 86400000)
  const hours = Math.floor((diffMs % 86400000) / 3600000)
  const minutes = Math.floor((diffMs % 3600000) / 60000)

  if (days > 0) return `Ends in ${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `Ends in ${hours}h ${minutes}m`
  return `Ends in ${minutes}m`
}

/**
 * FreeGameChip
 * Reads next ending free game from cached snapshot without extra network requests.
 * Renders gradient thumbnail, store name, game title, and live countdown ticking every 30s.
 * Falls back gracefully to generic text if no active games are found or cache is empty.
 */
export default function FreeGameChip() {
  const [gameInfo, setGameInfo] = useState(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    let cancelled = false

    async function findNextEndingGame() {
      try {
        // loadSnapshot returns cached value if available within TTL (10m)
        const [epicRes, gamerPowerRes] = await Promise.allSettled([
          loadSnapshot('epic-free-games'),
          loadSnapshot('gamerpower-giveaways'),
        ])

        const candidates = []
        if (epicRes.status === 'fulfilled' && Array.isArray(epicRes.value?.current)) {
          for (const item of epicRes.value.current) {
            const endMs = parseEndDate(item.end_date || item.endDate)
            if (endMs && endMs > Date.now()) {
              candidates.push({
                title: cleanTitle(item.title || item.name),
                store: normalizeStore(item) || 'Epic Games',
                endMs,
              })
            }
          }
        }

        if (gamerPowerRes.status === 'fulfilled' && Array.isArray(gamerPowerRes.value?.giveaways)) {
          for (const item of gamerPowerRes.value.giveaways) {
            const endMs = parseEndDate(item.end_date || item.endDate)
            if (endMs && endMs > Date.now()) {
              candidates.push({
                title: cleanTitle(item.title || item.name),
                store: normalizeStore(item) || 'Giveaway',
                endMs,
              })
            }
          }
        }

        // Sort by soonest ending
        candidates.sort((a, b) => a.endMs - b.endMs)

        if (!cancelled && candidates.length > 0) {
          setGameInfo(candidates[0])
        }
      } catch {
        // Fallback state used
      }
    }

    findNextEndingGame()

    return () => {
      cancelled = true
    }
  }, [])

  // Ticks every 30s for the live countdown
  useEffect(() => {
    if (!gameInfo?.endMs) return undefined

    const timer = setInterval(() => {
      setNow(Date.now())
    }, 30000)

    return () => clearInterval(timer)
  }, [gameInfo?.endMs])

  const diffMs = gameInfo ? gameInfo.endMs - now : 0
  const isEnded = diffMs <= 0

  if (!gameInfo || isEnded) {
    return (
      <div className="wr-auth-radar-chip wr-auth-radar-chip--fallback" aria-label="Free games ending soon">
        <div className="wr-auth-radar-thumb wr-auth-radar-thumb--gradient" aria-hidden="true" />
        <div className="wr-auth-radar-chip-body">
          <span className="wr-auth-radar-chip-store">Free radar</span>
          <span className="wr-auth-radar-chip-title">Free games ending soon</span>
        </div>
      </div>
    )
  }

  const countdownText = formatLiveCountdown(diffMs)

  return (
    <div className="wr-auth-radar-chip wr-auth-radar-chip--game" aria-label={`Free game: ${gameInfo.title}`}>
      <div className="wr-auth-radar-thumb wr-auth-radar-thumb--gradient" aria-hidden="true" />
      <div className="wr-auth-radar-chip-body">
        <div className="wr-auth-radar-chip-meta">
          <span className="wr-auth-radar-chip-store">{gameInfo.store}</span>
          <span className="wr-auth-radar-chip-countdown">{countdownText}</span>
        </div>
        <span className="wr-auth-radar-chip-title" title={gameInfo.title}>
          {gameInfo.title}
        </span>
      </div>
    </div>
  )
}
