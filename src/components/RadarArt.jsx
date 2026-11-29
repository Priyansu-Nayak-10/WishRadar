import React from 'react'

/**
 * RadarArt
 * CSS-only animated radar sweep and pulsing blips with 3 floating tags:
 * 1. "free game ending soon"
 * 2. "price drop"
 * 3. "Telegram alert sent"
 *
 * Uses Electric Blue tokens & theme variables.
 * Fully supports prefers-reduced-motion.
 */
export default function RadarArt({ className = '', compact = false }) {
  return (
    <div
      className={`wr-radar-art ${compact ? 'wr-radar-art--compact' : ''} ${className}`}
      aria-hidden="true"
    >
      <div className="wr-radar-container">
        {/* Radar concentric rings */}
        <div className="wr-radar-ring wr-radar-ring--1" />
        <div className="wr-radar-ring wr-radar-ring--2" />
        <div className="wr-radar-ring wr-radar-ring--3" />
        <div className="wr-radar-ring wr-radar-ring--4" />

        {/* Crosshair grid lines */}
        <div className="wr-radar-axis wr-radar-axis--h" />
        <div className="wr-radar-axis wr-radar-axis--v" />

        {/* Rotating sweep cone */}
        <div className="wr-radar-sweep" />

        {/* Center core pulse */}
        <div className="wr-radar-core">
          <div className="wr-radar-core-dot" />
          <div className="wr-radar-core-ping" />
        </div>

        {/* Pulsing radar blips */}
        <div className="wr-radar-blip wr-radar-blip--1" />
        <div className="wr-radar-blip wr-radar-blip--2" />
        <div className="wr-radar-blip wr-radar-blip--3" />

        {/* Floating contextual tags */}
        <div className="wr-radar-tag wr-radar-tag--free">
          <span className="wr-radar-tag-dot wr-radar-tag-dot--free" />
          <span className="wr-radar-tag-text">free game ending soon</span>
        </div>

        <div className="wr-radar-tag wr-radar-tag--deal">
          <span className="wr-radar-tag-dot wr-radar-tag-dot--deal" />
          <span className="wr-radar-tag-text">price drop -75%</span>
        </div>

        <div className="wr-radar-tag wr-radar-tag--telegram">
          <span className="wr-radar-tag-dot wr-radar-tag-dot--telegram" />
          <span className="wr-radar-tag-text">Telegram alert sent</span>
        </div>
      </div>
    </div>
  )
}
