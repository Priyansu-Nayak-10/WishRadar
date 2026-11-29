import React from 'react'

export function SaleThemeSvg({ theme = 'cyber' }) {
  if (theme === 'autumn') {
    return (
      <svg
        viewBox="0 0 220 140"
        className="pointer-events-none h-full w-full opacity-80"
        aria-hidden="true"
      >
        <g fill="none" stroke="rgba(251, 146, 60, 0.45)" strokeWidth="1.5">
          <path d="M156 26c14 4 24 16 20 30-14-4-24-16-20-30Z" fill="rgba(251, 146, 60, 0.16)" />
          <path d="M156 26l20 30" />
          <path d="M188 74c10 10 10 24-2 32-10-10-10-24 2-32Z" fill="rgba(251, 191, 36, 0.15)" />
          <path d="M188 74l-2 32" />
          <path d="M124 86c12-4 24 4 26 16-12 4-24-4-26-16Z" fill="rgba(249, 115, 22, 0.14)" />
          <path d="M124 86l26 16" />
        </g>
      </svg>
    )
  }

  if (theme === 'winter') {
    return (
      <svg
        viewBox="0 0 220 140"
        className="pointer-events-none h-full w-full opacity-80"
        aria-hidden="true"
      >
        <path
          d="M70 140c24-28 52-34 78-18 22 14 44 6 72-14v32H70Z"
          fill="rgba(125, 211, 252, 0.12)"
        />
        <path
          d="M110 140c24-20 48-22 72-10 14 7 26 4 38-6v16H110Z"
          fill="rgba(186, 230, 253, 0.14)"
        />
        <g stroke="rgba(186, 230, 253, 0.6)" strokeWidth="1.4" strokeLinecap="round">
          <path d="M168 24v22M157 35h22M160 27l16 16M176 27l-16 16" />
          <path d="M196 54v14M189 61h14M191 56l10 10M201 56l-10 10" />
          <circle cx="136" cy="52" r="2" fill="rgba(186, 230, 253, 0.6)" stroke="none" />
          <circle cx="152" cy="76" r="1.5" fill="rgba(186, 230, 253, 0.5)" stroke="none" />
        </g>
      </svg>
    )
  }

  if (theme === 'holiday') {
    return (
      <svg
        viewBox="0 0 220 140"
        className="pointer-events-none h-full w-full opacity-85"
        aria-hidden="true"
      >
        <path
          d="M80 18 Q130 50 175 26 T222 44"
          fill="none"
          stroke="rgba(226, 232, 240, 0.35)"
          strokeWidth="1.5"
        />
        <circle cx="105" cy="31" r="4.5" fill="#F87171" />
        <circle cx="135" cy="36" r="4.5" fill="#86EF4A" />
        <circle cx="164" cy="30" r="4.5" fill="#FBBF24" />
        <circle cx="192" cy="31" r="4.5" fill="#38BDF8" />
        <circle cx="212" cy="40" r="4.5" fill="#F87171" />
        <circle cx="135" cy="36" r="10" fill="rgba(134, 239, 74, 0.18)" />
        <circle cx="192" cy="31" r="10" fill="rgba(56, 189, 248, 0.18)" />
      </svg>
    )
  }

  if (theme === 'lunar') {
    return (
      <svg
        viewBox="0 0 220 140"
        className="pointer-events-none h-full w-full opacity-85"
        aria-hidden="true"
      >
        <g stroke="rgba(251, 191, 36, 0.55)" strokeWidth="1.4">
          <line x1="164" y1="0" x2="164" y2="26" />
          <rect x="150" y="26" width="28" height="36" rx="12" fill="rgba(239, 68, 68, 0.28)" />
          <line x1="164" y1="62" x2="164" y2="74" />
          <line x1="196" y1="0" x2="196" y2="42" />
          <rect x="185" y="42" width="22" height="28" rx="10" fill="rgba(251, 191, 36, 0.2)" />
          <line x1="196" y1="70" x2="196" y2="80" />
        </g>
      </svg>
    )
  }

  if (theme === 'spring') {
    return (
      <svg
        viewBox="0 0 220 140"
        className="pointer-events-none h-full w-full opacity-85"
        aria-hidden="true"
      >
        <g fill="rgba(244, 114, 182, 0.24)" stroke="rgba(244, 114, 182, 0.5)" strokeWidth="1.2">
          <ellipse cx="164" cy="34" rx="11" ry="6" transform="rotate(-24 164 34)" />
          <ellipse cx="194" cy="56" rx="9" ry="5" transform="rotate(32 194 56)" />
          <ellipse cx="144" cy="88" rx="10" ry="5" transform="rotate(18 144 88)" />
          <ellipse
            cx="182"
            cy="98"
            rx="11"
            ry="6"
            transform="rotate(-35 182 98)"
            fill="rgba(74, 222, 128, 0.2)"
            stroke="rgba(74, 222, 128, 0.45)"
          />
        </g>
      </svg>
    )
  }

  // Default: 'cyber' — neon glow, grid, and outlined %
  return (
    <svg
      viewBox="0 0 220 140"
      className="pointer-events-none h-full w-full opacity-80"
      aria-hidden="true"
    >
      <g stroke="rgba(22, 140, 255, 0.2)" strokeWidth="1">
        <path d="M110 15H220M110 45H220M110 75H220M110 105H220" />
        <path d="M130 0V140M160 0V140M190 0V140" />
      </g>
      <g fill="none" stroke="rgba(56, 189, 248, 0.55)" strokeWidth="2.5" strokeLinecap="round">
        <circle cx="155" cy="48" r="10" />
        <circle cx="192" cy="92" r="10" />
        <line x1="194" y1="42" x2="152" y2="98" />
      </g>
    </svg>
  )
}
