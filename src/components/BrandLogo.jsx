import React from 'react'

/**
 * Adaptive WishRadar brand logo using static SVG assets:
 * - Desktop (md and up): symbol + wordmark + tagline
 * - Mobile (below md): compact horizontal logo
 * - Stacked: centered vertical lockup for compact centered headers
 */
export function BrandLogo({ variant = 'navbar' }) {
  if (variant === 'stacked') {
    return (
      <img
        src="/brand/svg/wishradar-stacked-dark.svg"
        alt="WishRadar"
        width={903}
        height={530}
        className="h-14 w-auto"
      />
    )
  }

  const desktopHeight = variant === 'footer' ? 'h-10' : 'h-11'

  return (
    <>
      <img
        src="/brand/svg/wishradar-desktop-dark.svg"
        alt="WishRadar"
        width={1410}
        height={400}
        className={`hidden md:block ${desktopHeight} w-auto`}
      />
      <img
        src="/brand/svg/wishradar-mobile-dark.svg"
        alt="WishRadar"
        width={626}
        height={166}
        className="block md:hidden h-8 w-auto"
      />
    </>
  )
}
