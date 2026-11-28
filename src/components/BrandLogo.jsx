import React, { useId } from 'react'

/**
 * Controller + radar sweep mark matching the WishRadar brand identity.
 */
export function ControllerRadarMark({ size = 40, className = '' }) {
  const uid = useId().replace(/:/g, '')
  const sweepId = `wr-sweep-${uid}`
  const padId = `wr-pad-${uid}`
  const ringId = `wr-ring-${uid}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={sweepId} x1="34" y1="10" x2="54" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3AA0FF" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#168CFF" stopOpacity="0.06" />
        </linearGradient>
        <linearGradient id={padId} x1="16" y1="24" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#C8DDF7" />
        </linearGradient>
        <linearGradient id={ringId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3AA0FF" />
          <stop offset="100%" stopColor="#168CFF" />
        </linearGradient>
      </defs>

      {/* Radar rings & crosshairs */}
      <circle cx="34" cy="30" r="22" stroke="#168CFF" strokeOpacity="0.45" strokeWidth="1.5" />
      <circle cx="34" cy="30" r="15" stroke="#168CFF" strokeOpacity="0.35" strokeWidth="1.2" />
      <circle cx="34" cy="30" r="8" stroke="#168CFF" strokeOpacity="0.3" strokeWidth="1" />
      <path d="M34 6V54M10 30H58" stroke="#168CFF" strokeOpacity="0.28" strokeWidth="1" />

      {/* Radar sweep wedge */}
      <path d="M34 30L34 8A22 22 0 0 1 53 19Z" fill={`url(#${sweepId})`} />
      <line x1="34" y1="30" x2="51" y2="16" stroke="#3AA0FF" strokeWidth="2" strokeLinecap="round" />

      {/* Ping blip */}
      <circle cx="44" cy="22" r="2.2" fill="#86EF4A" />
      <circle cx="44" cy="22" r="4.2" fill="#86EF4A" fillOpacity="0.25" />

      {/* Orbit swoosh */}
      <path
        d="M8 38C5 28 13 18 27 14C15 20 11 29 14 36C18 44 33 46 47 41C34 49 13 48 8 38Z"
        fill={`url(#${ringId})`}
      />

      {/* Game controller */}
      <path
        d="M21 25.5C18.3 25.5 16.4 27.3 15.6 30.1L13.1 39.2C12.3 42.1 14.3 44.6 17.1 44.6C18.9 44.6 20.4 43.5 21.5 41.7L23.5 38.4C24.2 37.3 25.1 36.8 26.4 36.8H37.6C38.9 36.8 39.8 37.3 40.5 38.4L42.5 41.7C43.6 43.5 45.1 44.6 46.9 44.6C49.7 44.6 51.7 42.1 50.9 39.2L48.4 30.1C47.6 27.3 45.7 25.5 43 25.5H21Z"
        fill={`url(#${padId})`}
        stroke="#060B16"
        strokeWidth="1.4"
      />
      {/* D-pad */}
      <path
        d="M22.2 29.2H24.6V31.6H27V34H24.6V36.4H22.2V34H19.8V31.6H22.2V29.2Z"
        fill="#0E1626"
      />
      {/* Menu pills */}
      <rect x="29" y="31.8" width="2.6" height="1.5" rx="0.75" fill="#0E1626" />
      <rect x="33.2" y="31.8" width="2.6" height="1.5" rx="0.75" fill="#0E1626" />
      {/* Face buttons */}
      <circle cx="41.2" cy="29.6" r="1.45" fill="#0E1626" />
      <circle cx="44.2" cy="32.4" r="1.45" fill="#0E1626" />
      <circle cx="41.2" cy="35.2" r="1.45" fill="#0E1626" />
      <circle cx="38.2" cy="32.4" r="1.45" fill="#0E1626" />
    </svg>
  )
}

/**
 * Minimal WR monogram with orbit swoosh (used for social branding).
 */
export function WrMonogram({ size = 44, className = '' }) {
  const uid = useId().replace(/:/g, '')
  const rGrad = `wr-r-${uid}`

  return (
    <svg
      width={size}
      height={Math.round(size * 0.72)}
      viewBox="0 0 88 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={rGrad} x1="42" y1="12" x2="78" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3AA0FF" />
          <stop offset="100%" stopColor="#168CFF" />
        </linearGradient>
      </defs>

      {/* Bottom swoosh */}
      <path
        d="M10 43C4 52 16 58 34 54C20 54 12 49 16 42L10 43Z"
        fill={`url(#${rGrad})`}
      />
      {/* Top swoosh */}
      <path
        d="M36 16C48 7 68 8 76 18C67 12 52 11 40 18L36 16Z"
        fill={`url(#${rGrad})`}
      />

      {/* W */}
      <path
        d="M12 16H22.5L26.8 36.2L33.2 16H41.6L46.4 36.2L52.6 16H62.5L51.4 49H42.2L37.4 29.8L31.4 49H22.2L12 16Z"
        fill="#E8EEF8"
      />

      {/* R */}
      <path
        d="M52.5 16H68.8C75.8 16 80 19.8 80 25.8C80 30.2 77.5 33.4 73.2 34.8L79.8 49H69.5L64 36.2H58.8L56.2 49H46.5L52.5 16ZM60.2 28.8H66.5C69.4 28.8 71 27.6 71 25.5C71 23.6 69.6 22.6 66.8 22.6H61.4L60.2 28.8Z"
        fill={`url(#${rGrad})`}
      />

      {/* Sparkle */}
      <path
        d="M80 9L81.4 12.6L85 14L81.4 15.4L80 19L78.6 15.4L75 14L78.6 12.6L80 9Z"
        fill="#3AA0FF"
      />
    </svg>
  )
}

/**
 * Adaptive WishRadar brand lockup:
 * - Navbar desktop/tablet: horizontal lockup (top of brand sheet)
 * - Mobile header (<=600px): stacked lockup (bottom middle of brand sheet)
 * - Footer: compact horizontal lockup
 */
export function BrandLogo({ variant = 'navbar' }) {
  if (variant === 'footer') {
    return (
      <span className="brand-lockup brand-lockup--footer">
        <ControllerRadarMark size={36} className="brand-lockup__icon" />
        <span className="brand-copy">
          <span className="brand-name">
            Wish<em>Radar</em>
          </span>
        </span>
      </span>
    )
  }

  return (
    <>
      <span className="brand-lockup brand-lockup--horizontal">
        <ControllerRadarMark size={44} className="brand-lockup__icon" />
        <span className="brand-copy">
          <span className="brand-name">
            Wish<em>Radar</em>
          </span>
          <span className="brand-caption">TRACK • WISHLIST • SAVE</span>
        </span>
      </span>

      <span className="brand-lockup brand-lockup--stacked" aria-hidden="true">
        <ControllerRadarMark size={32} className="brand-lockup__icon" />
        <span className="brand-name brand-name--stacked">
          Wish<em>Radar</em>
        </span>
      </span>
    </>
  )
}
