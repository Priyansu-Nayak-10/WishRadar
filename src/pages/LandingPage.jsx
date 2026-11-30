import React from 'react'
import { BrandLogo } from '../components/BrandLogo'
import RadarArt from '../components/RadarArt'
import { botUrl } from '../lib/telegramBot'
import {
  GiftIcon,
  TagIcon,
  HeartIcon,
  SendIcon,
  CheckIcon,
  LockIcon,
} from '../components/icons'

/**
 * LandingPage
 * Public page for signed-out visitors at route "/".
 * Explains WishRadar with Electric Blue theme.
 */
export default function LandingPage({ onSignIn, onSignUp, onExplore: _onExplore }) {
  const scrollToSection = (id) => {
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <div className="wr-landing">
      {/* Sticky Top Header */}
      <header className="wr-landing__header">
        <div className="wr-landing__header-inner">
          <a
            href="/"
            className="wr-landing__brand"
            onClick={(e) => {
              e.preventDefault()
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          >
            <BrandLogo variant="navbar" />
          </a>

          <nav className="wr-landing__nav" aria-label="Landing navigation">
            <button
              type="button"
              className="wr-landing__nav-link"
              onClick={() => scrollToSection('features')}
            >
              Features
            </button>
            <button
              type="button"
              className="wr-landing__nav-link"
              onClick={() => scrollToSection('how-it-works')}
            >
              How it works
            </button>
          </nav>

          <div className="wr-landing__actions">
            <a
              href={botUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="wr-landing__nav-link wr-landing__telegram-link"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              Telegram Bot
            </a>
            <button
              type="button"
              className="wr-landing__btn-ghost"
              onClick={onSignIn}
            >
              Sign in
            </button>
            <button
              type="button"
              className="wr-landing__btn-primary"
              onClick={onSignUp}
            >
              Create free account
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="wr-landing__hero">
        <div className="wr-landing__hero-container">
          <div className="wr-landing__hero-content">
            <div className="wr-landing__pill">
              <span className="wr-landing__pill-dot" />
              <span>Real-time Gaming Deals &amp; Free Games Tracker</span>
            </div>

            <h1 className="wr-landing__title">
              Your wishlist, watched <br className="hidden sm:inline" />
              <span className="wr-landing__title-gradient">around the clock.</span>
            </h1>

            <p className="wr-landing__lead">
              Never miss a 100% free giveaway or a historic price drop again. WishRadar
              monitors Epic, Steam, GOG, and top stores 24/7 and delivers instant
              Telegram alerts before offers expire.
            </p>

            <div className="wr-landing__cta-group">
              <button
                type="button"
                className="wr-landing__cta-main"
                onClick={onSignUp}
              >
                <span>Create free account</span>
                <span className="wr-landing__cta-arrow" aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                className="wr-landing__cta-secondary"
                onClick={onSignIn}
              >
                I already have one
              </button>
            </div>

            <div className="wr-landing__trust-row">
              <div className="wr-landing__trust-item">
                <CheckIcon size={16} className="wr-landing__trust-icon" />
                <span>100% Free forever</span>
              </div>
              <div className="wr-landing__trust-item">
                <CheckIcon size={16} className="wr-landing__trust-icon" />
                <span>No credit card required</span>
              </div>
              <div className="wr-landing__trust-item">
                <CheckIcon size={16} className="wr-landing__trust-icon" />
                <span>Instant Telegram alerts</span>
              </div>
            </div>
          </div>

          <div className="wr-landing__hero-visual">
            <RadarArt />
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="wr-landing__section">
        <div className="wr-landing__section-container">
          <div className="wr-landing__section-header">
            <span className="lr-section-heading__kicker">FEATURES</span>
            <h2 className="wr-landing__section-title">
              Everything you need to <span className="wr-landing__title-gradient">game for less</span>
            </h2>
            <p className="wr-landing__section-subtitle">
              Built by gamers, for gamers. Streamlined intelligence across all major platforms.
            </p>
          </div>

          <div className="wr-landing__features-grid">
            {/* Feature 1: Free Now */}
            <div className="wr-landing__feature-card">
              <div className="wr-landing__feature-top">
                <div className="wr-landing__feature-icon wr-landing__feature-icon--free">
                  <GiftIcon size={24} />
                </div>
                <span className="wr-landing__lock-tag">
                  <LockIcon size={12} />
                  <span>Account</span>
                </span>
              </div>
              <h3 className="wr-landing__feature-title">Free Now Radar</h3>
              <p className="wr-landing__feature-desc">
                Never pay for a game that goes free. Real-time radar of active giveaways on Epic Games, Steam, GOG, and itch.io with end-time countdowns.
              </p>
              <ul className="wr-landing__feature-bullets">
                <li><CheckIcon size={14} /> Active &amp; upcoming giveaways</li>
                <li><CheckIcon size={14} /> Direct official store claim links</li>
                <li><CheckIcon size={14} /> One-click Add to Owned Library</li>
              </ul>
            </div>

            {/* Feature 2: Deals */}
            <div className="wr-landing__feature-card">
              <div className="wr-landing__feature-top">
                <div className="wr-landing__feature-icon wr-landing__feature-icon--deals">
                  <TagIcon size={24} />
                </div>
                <span className="wr-landing__lock-tag">
                  <LockIcon size={12} />
                  <span>Account</span>
                </span>
              </div>
              <h3 className="wr-landing__feature-title">Game Deals &amp; Lowest Ever</h3>
              <p className="wr-landing__feature-desc">
                Curated discounts across trusted digital retailers. Clearly shows all-time low badges so you know if you are getting the absolute best price.
              </p>
              <ul className="wr-landing__feature-bullets">
                <li><CheckIcon size={14} /> Verified all-time historical lows</li>
                <li><CheckIcon size={14} /> Store, price &amp; discount filtering</li>
                <li><CheckIcon size={14} /> INR pricing with regional conversion</li>
              </ul>
            </div>

            {/* Feature 3: Wishlist */}
            <div className="wr-landing__feature-card">
              <div className="wr-landing__feature-top">
                <div className="wr-landing__feature-icon wr-landing__feature-icon--wishlist">
                  <HeartIcon size={24} />
                </div>
                <span className="wr-landing__lock-tag">
                  <LockIcon size={12} />
                  <span>Account</span>
                </span>
              </div>
              <h3 className="wr-landing__feature-title">Cross-Platform Wishlist</h3>
              <p className="wr-landing__feature-desc">
                A single unified wishlist for all your games, independent of launchers. Synced to your cloud profile across all your devices.
              </p>
              <ul className="wr-landing__feature-bullets">
                <li><CheckIcon size={14} /> Add any PC or console game title</li>
                <li><CheckIcon size={14} /> Mark games as owned in your library</li>
                <li><CheckIcon size={14} /> Instant notification trigger points</li>
              </ul>
            </div>

            {/* Feature 4: Telegram Alerts */}
            <div className="wr-landing__feature-card">
              <div className="wr-landing__feature-top">
                <div className="wr-landing__feature-icon wr-landing__feature-icon--telegram">
                  <SendIcon size={24} />
                </div>
                <span className="wr-landing__lock-tag">
                  <LockIcon size={12} />
                  <span>Account</span>
                </span>
              </div>
              <h3 className="wr-landing__feature-title">Instant Telegram Alerts</h3>
              <p className="wr-landing__feature-desc">
                Get a DM straight to Telegram the moment a wishlisted game drops in price or a limited-time free game is about to end.
              </p>
              <ul className="wr-landing__feature-bullets">
                <li><CheckIcon size={14} /> 6-hour &amp; 24-hour expiration warnings</li>
                <li><CheckIcon size={14} /> Configurable alert modes (all / wishlist)</li>
                <li><CheckIcon size={14} /> Zero email clutter, right in your messenger</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="wr-landing__section wr-landing__section--alt">
        <div className="wr-landing__section-container">
          <div className="wr-landing__section-header">
            <span className="lr-section-heading__kicker">HOW IT WORKS</span>
            <h2 className="wr-landing__section-title">
              Three steps to <span className="wr-landing__title-gradient">never missing out</span>
            </h2>
          </div>

          <div className="wr-landing__steps-grid">
            <div className="wr-landing__step-card">
              <div className="wr-landing__step-number">01</div>
              <h3 className="wr-landing__step-title">Create free account</h3>
              <p className="wr-landing__step-desc">
                Sign up in seconds with Google or email. No credit card or sensitive gaming credentials needed.
              </p>
            </div>

            <div className="wr-landing__step-card">
              <div className="wr-landing__step-number">02</div>
              <h3 className="wr-landing__step-title">Wishlist your games</h3>
              <p className="wr-landing__step-desc">
                Search thousands of titles and add the ones you want. Track existing ownership in your library.
              </p>
            </div>

            <div className="wr-landing__step-card">
              <div className="wr-landing__step-number">03</div>
              <h3 className="wr-landing__step-title">Connect Telegram bot</h3>
              <p className="wr-landing__step-desc">
                Link our Telegram bot with a single code and get notified automatically the second prices drop.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Closing CTA Band */}
      <section className="wr-landing__cta-band">
        <div className="wr-landing__cta-band-inner">
          <div className="wr-landing__cta-band-content">
            <h2 className="wr-landing__cta-band-title">
              Ready to stop overpaying for games?
            </h2>
            <p className="wr-landing__cta-band-lead">
              Join gamers already tracking free drops and wishlist discounts with WishRadar.
            </p>
          </div>
          <div className="wr-landing__cta-band-actions">
            <button
              type="button"
              className="wr-landing__cta-main"
              onClick={onSignUp}
            >
              <span>Get started for free</span>
              <span className="wr-landing__cta-arrow" aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              className="wr-landing__cta-secondary"
              onClick={onSignIn}
            >
              Sign in
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
