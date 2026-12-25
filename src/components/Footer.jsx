import { BrandLogo } from './BrandLogo'
import PlatformIcons from './PlatformIcons'
import { INDIA_STORE_TIERS } from '../lib/indiaStores'

export default function Footer({ onNavigate, onNavigateFreeTab }) {
  function handleInternalClick(event, destination) {
    event.preventDefault()
    if (destination === 'telegram') {
      onNavigate?.('account', '#telegram-card')
      let attempts = 0
      const maxAttempts = 40
      const tryScroll = () => {
        const target = document.getElementById('telegram-card')
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' })
          return
        }
        attempts += 1
        if (attempts < maxAttempts) {
          window.setTimeout(tryScroll, 50)
        }
      }
      window.setTimeout(tryScroll, 50)
      return
    }

    if (destination === 'upcoming') {
      if (onNavigateFreeTab) {
        onNavigateFreeTab('coming')
      } else {
        onNavigate?.('free')
      }
      return
    }

    onNavigate?.(destination)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <footer className="app-footer">
      <div className="footer-inner">
        <div className="footer-grid">
          {/* Column 1: Brand, Platforms & Live Radar Status */}
          <div className="footer-col footer-col--brand">
            <a
              href="/"
              className="footer-brand"
              onClick={(e) => handleInternalClick(e, 'discover')}
              aria-label="WishRadar home"
            >
              <BrandLogo variant="footer" />
            </a>
            <p className="footer-tagline">
              Free games, PC deals and alerts for PC, PlayStation and Xbox players.
            </p>

            <div className="footer-platforms" aria-label="Supported platforms">
              <span className="footer-platform-pill">
                <PlatformIcons platforms={['PC']} size={12} maxIcons={1} />
                <span>PC</span>
              </span>
              <span className="footer-platform-pill">
                <PlatformIcons platforms={['PlayStation']} size={12} maxIcons={1} />
                <span>PlayStation</span>
              </span>
              <span className="footer-platform-pill">
                <PlatformIcons platforms={['Xbox']} size={12} maxIcons={1} />
                <span>Xbox</span>
              </span>
            </div>

            <div className="footer-radar-status">
              <span className="footer-radar-dot" aria-hidden="true" />
              <span>{`RADAR ONLINE · ${INDIA_STORE_TIERS.length} STORES TRACKED`}</span>
            </div>
          </div>

          {/* Column 2: Explore */}
          <div className="footer-col">
            <h4 className="footer-heading">
              <span className="footer-heading__dot footer-heading__dot--blue" aria-hidden="true" />
              <span>Explore</span>
            </h4>
            <ul className="footer-links">
              <li>
                <a
                  href="/"
                  className="footer-link"
                  onClick={(e) => handleInternalClick(e, 'discover')}
                >
                  <span className="footer-link__bar" aria-hidden="true" />
                  <span>Home</span>
                </a>
              </li>
              <li>
                <a
                  href="/free"
                  className="footer-link"
                  onClick={(e) => handleInternalClick(e, 'free')}
                >
                  <span className="footer-link__bar" aria-hidden="true" />
                  <span>Free now</span>
                  <span className="footer-live-badge">LIVE</span>
                </a>
              </li>
              <li>
                <a
                  href="/deals"
                  className="footer-link"
                  onClick={(e) => handleInternalClick(e, 'deals')}
                >
                  <span className="footer-link__bar" aria-hidden="true" />
                  <span>Deals</span>
                </a>
              </li>
              <li>
                <a
                  href="/sales"
                  className="footer-link"
                  onClick={(e) => handleInternalClick(e, 'sales')}
                >
                  <span className="footer-link__bar" aria-hidden="true" />
                  <span>Sale calendar</span>
                </a>
              </li>
              <li>
                <a
                  href="/free?tab=coming"
                  className="footer-link"
                  onClick={(e) => handleInternalClick(e, 'upcoming')}
                >
                  <span className="footer-link__bar" aria-hidden="true" />
                  <span>Coming Next</span>
                </a>
              </li>
              <li>
                <a
                  href="/wishlist"
                  className="footer-link"
                  onClick={(e) => handleInternalClick(e, 'wishlist')}
                >
                  <span className="footer-link__bar" aria-hidden="true" />
                  <span>Wishlist</span>
                </a>
              </li>
              <li>
                <a
                  href="/news"
                  className="footer-link"
                  onClick={(e) => handleInternalClick(e, 'news')}
                >
                  <span className="footer-link__bar" aria-hidden="true" />
                  <span>News</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Account & Telegram Bot CTA */}
          <div className="footer-col">
            <h4 className="footer-heading">
              <span className="footer-heading__dot footer-heading__dot--violet" aria-hidden="true" />
              <span>Account</span>
            </h4>
            <ul className="footer-links">
              <li>
                <a
                  href="/account"
                  className="footer-link"
                  onClick={(e) => handleInternalClick(e, 'account')}
                >
                  <span className="footer-link__bar" aria-hidden="true" />
                  <span>Account</span>
                </a>
              </li>
              <li>
                <a
                  href="/library"
                  className="footer-link"
                  onClick={(e) => handleInternalClick(e, 'library')}
                >
                  <span className="footer-link__bar" aria-hidden="true" />
                  <span>Library</span>
                </a>
              </li>
              <li className="footer-telegram-item">
                <a
                  href="/account#telegram-card"
                  className="footer-telegram-cta"
                  onClick={(e) => handleInternalClick(e, 'telegram')}
                >
                  <svg className="footer-telegram-cta__icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
                  </svg>
                  <span className="footer-telegram-cta__copy">
                    <strong>Telegram alerts</strong>
                    <small>Instant deal bot ↗</small>
                  </span>
                </a>
              </li>
            </ul>
          </div>

          {/* Column 4: Data credits & News feeds */}
          <div className="footer-col">
            <h4 className="footer-heading">
              <span className="footer-heading__dot footer-heading__dot--free" aria-hidden="true" />
              <span>Data credits</span>
            </h4>
            <ul className="footer-links footer-credits">
              <li>
                <a
                  href="https://rawg.io"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link footer-link--ext"
                >
                  <span>RAWG</span>
                  <span className="footer-link__ext-arrow" aria-hidden="true">↗</span>
                </a>
              </li>
              <li>
                <a
                  href="https://www.gamerpower.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link footer-link--ext"
                >
                  <span>GamerPower</span>
                  <span className="footer-link__ext-arrow" aria-hidden="true">↗</span>
                </a>
              </li>
              <li>
                <a
                  href="https://isthereanydeal.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link footer-link--ext"
                >
                  <span>Prices from IsThereAnyDeal</span>
                  <span className="footer-link__ext-arrow" aria-hidden="true">↗</span>
                </a>
              </li>
              <li>
                <a
                  href="https://www.freetogame.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link footer-link--ext"
                >
                  <span>FreeToGame</span>
                  <span className="footer-link__ext-arrow" aria-hidden="true">↗</span>
                </a>
              </li>
            </ul>

            <div className="footer-news-block">
              <span className="footer-sublabel">News feeds</span>
              <div className="footer-news-chips">
                <a
                  href="https://www.ign.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-news-chip footer-news-chip--ign"
                >
                  IGN
                </a>
                <a
                  href="https://www.pcgamer.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-news-chip footer-news-chip--pcg"
                >
                  PC Gamer
                </a>
                <a
                  href="https://www.gamespot.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-news-chip footer-news-chip--gs"
                >
                  GameSpot
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="footer-bottom">
          <div className="footer-bottom-links">
            <a
              href="/privacy"
              className="footer-link"
              onClick={(e) => handleInternalClick(e, 'privacy')}
            >
              Privacy policy
            </a>
            <span className="footer-sep" aria-hidden="true">{'\u00b7'}</span>
            <a
              href="/terms"
              className="footer-link"
              onClick={(e) => handleInternalClick(e, 'terms')}
            >
              Terms of service
            </a>
            <span className="footer-sep" aria-hidden="true">{'\u00b7'}</span>
            <a
              href="/data-deletion"
              className="footer-link"
              onClick={(e) => handleInternalClick(e, 'data-deletion')}
            >
              Data deletion
            </a>
          </div>
          <span className="footer-copyright">
            {'\u00a9'} 2026 WishRadar
          </span>
          <p className="footer-disclaimer">
            Not affiliated with Steam, Epic Games, Sony or Microsoft. Prices and offers can change, so check the store before buying. Some store links may be affiliate links. We may earn a commission at no extra cost to you.
            {' '}Icons: Simple Icons via react-icons/si (CC0 1.0), Font Awesome Free via react-icons/fa6 (CC BY 4.0), Bootstrap Icons via react-icons/bs (MIT).
          </p>
        </div>
      </div>
    </footer>
  )
}
