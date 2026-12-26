import { useEffect, useState } from 'react'

export const MOBILE_BREAKPOINT_QUERY = '(max-width: 640px)'

/**
 * Returns the page size for the current viewport so 5/3-column desktop grids
 * receive multiples of 15 and 2-column mobile grids receive multiples of 14.
 */
export function resolveResponsivePageSize(isMobile, desktopSize = 15, mobileSize = 14) {
  return isMobile ? mobileSize : desktopSize
}

export function useResponsivePageSize(desktopSize = 15, mobileSize = 14) {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false
    }
    return window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined
    }
    const mq = window.matchMedia(MOBILE_BREAKPOINT_QUERY)
    const sync = () => setIsMobile(Boolean(mq.matches))
    sync()
    mq.addEventListener?.('change', sync)
    return () => mq.removeEventListener?.('change', sync)
  }, [])

  return resolveResponsivePageSize(isMobile, desktopSize, mobileSize)
}
