import { useEffect, useState } from 'react'

/**
 * Delays showing a loading skeleton by `delayMs` (default 150ms) to avoid
 * flashing skeletons on fast responses, and suppresses loading when `hasData` is true.
 */
export function useDelayedLoading(loading, hasData = false, delayMs = 150) {
  const active = Boolean(loading && !hasData)
  const [prevActive, setPrevActive] = useState(active)
  const [showSkeleton, setShowSkeleton] = useState(false)

  if (active !== prevActive) {
    setPrevActive(active)
    setShowSkeleton(false)
  }

  useEffect(() => {
    if (!active) return undefined
    const timer = setTimeout(() => {
      setShowSkeleton(true)
    }, delayMs)
    return () => clearTimeout(timer)
  }, [active, delayMs])

  return Boolean(active && showSkeleton)
}
