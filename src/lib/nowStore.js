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

// ─── Shared 1-second ticking clock (pauses when tab hidden, resyncs on return) ─
const secListeners = new Set()
let currentSecNow = Date.now()
let secIntervalId = null
let visibilityListenerAttached = false

function notifySecListeners() {
  currentSecNow = Date.now()
  for (const fn of secListeners) {
    fn()
  }
}

function startSecTimer() {
  if (secIntervalId !== null) return
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  secIntervalId = setInterval(notifySecListeners, 1000)
}

function stopSecTimer() {
  if (secIntervalId !== null) {
    clearInterval(secIntervalId)
    secIntervalId = null
  }
}

function handleVisibilityChange() {
  if (typeof document === 'undefined') return
  if (document.visibilityState === 'hidden') {
    stopSecTimer()
  } else {
    notifySecListeners()
    if (secListeners.size > 0) {
      startSecTimer()
    }
  }
}

export function subscribeSecond(listener) {
  secListeners.add(listener)
  if (secListeners.size === 1) {
    currentSecNow = Date.now()
    startSecTimer()
    if (typeof document !== 'undefined' && !visibilityListenerAttached) {
      document.addEventListener('visibilitychange', handleVisibilityChange)
      visibilityListenerAttached = true
    }
  }

  return () => {
    secListeners.delete(listener)
    if (secListeners.size === 0) {
      stopSecTimer()
      if (typeof document !== 'undefined' && visibilityListenerAttached) {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
        visibilityListenerAttached = false
      }
    }
  }
}

export function getSecondSnapshot() {
  return currentSecNow
}

export function useSecondNow(enabled = true) {
  const [frozenNow] = useState(() => Date.now())
  const getFrozenSnapshot = useCallback(() => frozenNow, [frozenNow])

  return useSyncExternalStore(
    enabled ? subscribeSecond : noopSubscribe,
    enabled ? getSecondSnapshot : getFrozenSnapshot,
    enabled ? getSecondSnapshot : getFrozenSnapshot
  )
}
