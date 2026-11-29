import React from 'react'
import { BrandLogo } from './BrandLogo'
import FreeGameChip from './FreeGameChip'
import { GiftIcon, TagIcon, SendIcon } from './icons'

/**
 * AuthLeftPanel
 * Left showcase panel matching the approved wishradar-auth-left-panel design:
 * - Logo pinned top-left (no tagline, no "WISHRADAR INTELLIGENCE", no blue line)
 * - Large CSS-only radar bleeding off the right edge with slow rotating sweep and pulsing red/green/blue blips
 * - Three floating elements: (a) FreeGameChip with live countdown, (b) Price drop −75% (green dot), (c) Telegram alert sent (blue dot)
 * - Dark gradient fade at bottom
 * - Headline "Free games don't wait. Neither should you." in one color
 * - Three benefit rows with icons (GiftIcon, TagIcon, SendIcon)
 */
export default function AuthLeftPanel() {
  return (
    <div className="wr-auth-showcase">
      {/* Pinned Top-Left Brand Logo */}
      <div className="wr-auth-showcase-top">
        <BrandLogo variant="navbar" />
      </div>

      {/* Large Centrepiece Radar bleeding off right edge */}
      <div className="wr-auth-radar-viewport" aria-hidden="true">
        <div className="wr-auth-radar-centerpiece">
          {/* Concentric rings */}
          <div className="wr-auth-radar-ring wr-auth-radar-ring--1" />
          <div className="wr-auth-radar-ring wr-auth-radar-ring--2" />
          <div className="wr-auth-radar-ring wr-auth-radar-ring--3" />
          <div className="wr-auth-radar-ring wr-auth-radar-ring--4" />
          <div className="wr-auth-radar-ring wr-auth-radar-ring--5" />

          {/* Crosshair axis lines */}
          <div className="wr-auth-radar-axis wr-auth-radar-axis--h" />
          <div className="wr-auth-radar-axis wr-auth-radar-axis--v" />

          {/* Slow rotating sweep cone */}
          <div className="wr-auth-radar-sweep" />

          {/* Pulsing colored blips (Red, Green, Blue) */}
          <div className="wr-auth-radar-blip wr-auth-radar-blip--red" />
          <div className="wr-auth-radar-blip wr-auth-radar-blip--green" />
          <div className="wr-auth-radar-blip wr-auth-radar-blip--blue" />

          {/* Center core */}
          <div className="wr-auth-radar-core" />
        </div>

        {/* Floating Elements on Radar */}
        {/* Element A: Free game card with live countdown */}
        <div className="wr-auth-float-item wr-auth-float-item--game">
          <FreeGameChip />
        </div>

        {/* Element B: Price drop chip with green dot */}
        <div className="wr-auth-float-item wr-auth-float-item--price">
          <span className="wr-auth-tag-dot wr-auth-tag-dot--green" />
          <span className="wr-auth-tag-text">Price drop −75%</span>
        </div>

        {/* Element C: Telegram alert sent chip with blue dot */}
        <div className="wr-auth-float-item wr-auth-float-item--telegram">
          <span className="wr-auth-tag-dot wr-auth-tag-dot--blue" />
          <span className="wr-auth-tag-text">Telegram alert sent</span>
        </div>
      </div>

      {/* Bottom Content with dark gradient fade for contrast */}
      <div className="wr-auth-showcase-bottom">
        <h1 className="wr-auth-showcase-headline">
          Free games don't wait. Neither should you.
        </h1>

        <div className="wr-auth-benefits-list">
          <div className="wr-auth-benefit-row">
            <span className="wr-auth-benefit-icon-wrap wr-auth-benefit-icon-wrap--gift">
              <GiftIcon size={16} />
            </span>
            <p className="wr-auth-benefit-desc">
              <strong>Free-game radar:</strong> Every 100% free giveaway, before it expires.
            </p>
          </div>

          <div className="wr-auth-benefit-row">
            <span className="wr-auth-benefit-icon-wrap wr-auth-benefit-icon-wrap--tag">
              <TagIcon size={16} />
            </span>
            <p className="wr-auth-benefit-desc">
              <strong>Lowest-price alerts:</strong> Know when a wishlist game hits its best price.
            </p>
          </div>

          <div className="wr-auth-benefit-row">
            <span className="wr-auth-benefit-icon-wrap wr-auth-benefit-icon-wrap--send">
              <SendIcon size={16} />
            </span>
            <p className="wr-auth-benefit-desc">
              <strong>Telegram alerts:</strong> Messages straight to your phone.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
