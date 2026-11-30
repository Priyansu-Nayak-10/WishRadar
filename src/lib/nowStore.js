import { useSyncExternalStore, useState, useCallback } from 'react'

const TICK_MS = 60000
const listeners = new Set()
let currentNow = Date.now()
let intervalId = null

function subscribe(listener) {
  listeners.add(listener)
  if (listeners.size === 1 && intervalId === null) {
    currentNow = Date.now()
    intervalId = setInterval(() => {
      currentNow = Date.now()
      for (const fn of listeners) {
        fn()
      }
    }, TICK_MS)
  }

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && intervalId !== null) {
      clearInterval(intervalId)
      intervalId = null
    }
  }
}

export function getSnapshot() {
  return currentNow
}

export function getServerSnapshot() {
  return currentNow
}

export const noopSubscribe = () => () => {}
export { subscribe, listeners }

/**
 * Subscribes to a single shared 60-second clock when enabled.
 * Only one setInterval exists across the entire app while >= 1 subscriber is mounted.
 * When enabled is false, does not subscribe to the clock and returns a stable frozen timestamp.
 */
export function useNow(enabled = true) {
  const [frozenNow] = useState(() => Date.now())
  const getFrozenSnapshot = useCallback(() => frozenNow, [frozenNow])

  return useSyncExternalStore(
    enabled ? subscribe : noopSubscribe,
    enabled ? getSnapshot : getFrozenSnapshot,
    enabled ? getServerSnapshot : getFrozenSnapshot
  )
}
