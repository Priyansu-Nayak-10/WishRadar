import { useEffect, useState } from 'react'

/**
 * Delays showing a loading skeleton by `delayMs` (default 150ms) to avoid
 * flashing skeletons on fast responses, and suppresses loading when `hasData` is true.
 */
export function useDelayedLoading(loading, hasData = false, delayMs = 150) {
  const [showSkeleton, setShowSkeleton] = useState(false)

  useEffect(() => {
    if (!loading || hasData) {
      setShowSkeleton(false)
      return undefined
    }
    const timer = setTimeout(() => {
      setShowSkeleton(true)
    }, delayMs)
    return () => clearTimeout(timer)
  }, [loading, hasData, delayMs])

  return Boolean(loading && !hasData && showSkeleton)
}
