import { SITE_INFO } from '../data/siteInfo.js'
import '../styles/legalPages.css'

export default function PrivacyPolicy({ onNavigate }) {
  const tocItems = [
    { id: 'who-we-are', title: '1. Who We Are & Contact' },
    { id: 'data-collected', title: '2. Data We Collect & Why' },
    { id: 'browser-storage', title: '3. Browser Storage' },
    { id: 'third-parties', title: '4. Third-Party Services' },
    { id: 'no-sale', title: '5. No Sale of Personal Data' },
    { id: 'retention', title: '6. Data Retention' },
    { id: 'your-rights', title: '7. Your Choices & Rights' },
    { id: 'security', title: '8. Security Measures' },
    { id: 'children', title: '9. Age Requirement & Children' },
    { id: 'regional', title: '10. Regional Rights (India & EU/UK)' },
    { id: 'changes', title: '11. Changes to This Policy' },
  ]

  return (
    <div className="wr-legal-page">
      <div className="wr-legal-container">
        {/* Table of contents - desktop */}
        <nav className="wr-legal-toc" aria-label="Privacy policy table of contents">
          <div className="wr-legal-toc__title">Contents</div>
          <ul className="wr-legal-toc__list">
            {tocItems.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`} className="wr-legal-toc__link">
                  {item.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* Prose Content */}
        <article className="wr-legal-prose">
          <header className="wr-legal-header">
            <h1>Privacy Policy</h1>
            <div className="wr-legal-date">Last updated: {SITE_INFO.lastUpdated}</div>
          </header>

          <section id="who-we-are" className="wr-legal-section">
            <h2>1. Who We Are & Contact</h2>
            <p>
              WishRadar ({SITE_INFO.url}) is a free game intelligence platform designed to help players
              track free game giveaways, monitor game discounts, and organize their personal game libraries.
            </p>
            <p>
              <strong>Operator:</strong> {SITE_INFO.ownerName}<br />
              <strong>Contact Email:</strong>{' '}
              <a href={`mailto:${SITE_INFO.contactEmail}`} className="wr-legal-link">
                {SITE_INFO.contactEmail}
              </a><br />
              <strong>Governing Country:</strong> {SITE_INFO.governingCountry}
            </p>
          </section>

          <section id="data-collected" className="wr-legal-section">
            <h2>2. What Data We Collect & Why</h2>
            <p>
              We collect only the minimum personal data required to authenticate you, sync your saved games,
              and deliver automated deal alerts.
            </p>

            <div className="wr-legal-table-wrap">
              <table className="wr-legal-table">
                <thead>
                  <tr>
                    <th>Data Item</th>
                    <th>Purpose</th>
                    <th>Where Stored</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Email Address & Password</strong></td>
                    <td>Authentication and password reset. Passwords are encrypted by Supabase Auth; we never see raw passwords.</td>
                    <td>Supabase Auth (Postgres encrypted)</td>
                  </tr>
                  <tr>
                    <td><strong>Google / Facebook Account ID & Email</strong></td>
                    <td>OAuth single sign-on authentication when you choose social login.</td>
                    <td>Supabase Auth</td>
                  </tr>
                  <tr>
                    <td><strong>Gamer Display Name & Avatar ID</strong></td>
                    <td>Displaying your gamertag profile in the app header and account card.</td>
                    <td><code>public.profiles</code> table & <code>localStorage</code></td>
                  </tr>
                  <tr>
                    <td><strong>Saved Games (Library & Wishlist)</strong></td>
                    <td>Syncing your bookmarked games across sessions, tracking lowest prices, and checking alert thresholds.</td>
                    <td><code>public.saved_games</code> table & <code>localStorage</code></td>
                  </tr>
                  <tr>
                    <td><strong>Telegram Chat ID & Username</strong></td>
                    <td>Delivering requested real-time price drops and free-game announcements to your Telegram chat.</td>
                    <td><code>public.telegram_connections</code> table</td>
                  </tr>
                  <tr>
                    <td><strong>Notification & Alert Settings</strong></td>
                    <td>Remembering discount sensitivity (any, good, great) and category preferences.</td>
                    <td><code>public.notification_settings</code> table & <code>localStorage</code></td>
                  </tr>
                  <tr>
                    <td><strong>Temporary Telegram Link Codes</strong></td>
                    <td>Short-lived 15-minute verification codes to securely bind your Telegram bot session to your user account.</td>
                    <td><code>public.telegram_link_codes</code> (expires after 15 minutes; retained until replaced or account deletion)</td>
                  </tr>
                  <tr>
                    <td><strong>Sent Alert History Logs</strong></td>
                    <td>Anti-spam rate limiting: prevents sending duplicate alerts for the same game window within cooldown periods.</td>
                    <td><code>public.sent_alerts</code> table</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="browser-storage" className="wr-legal-section">
            <h2>3. Data Stored in Your Browser</h2>
            <p>
              We do not use tracking cookies or advertising cookies. We use browser Web Storage
              (<code>localStorage</code> and <code>sessionStorage</code>) for client state and offline support:
            </p>
            <ul>
              <li><code>wishradar_library</code> (localStorage): Cached copy of your game library for instant loading and guest mode.</li>
              <li><code>wishradar_wishlist</code> (localStorage): Cached copy of your wishlist for instant loading and guest mode.</li>
              <li><code>wishradar_user_profile</code> (localStorage): Cached display name, avatar identifier, and user ID.</li>
              <li><code>wishradar_alert_sensitivity</code> (localStorage): Alert threshold preference (e.g. good, great).</li>
              <li><code>wishradar_wishlist_itad_v1</code> (localStorage): Price lookup cache derived from wishlist game titles; cleared on sign-out.</li>
              <li><code>wishradar_saved_games_owner</code> (localStorage): Ownership marker used to prevent saved lists crossing accounts.</li>
              <li><code>wishradar_free_telegram_dismissed</code> (localStorage): UI preference flag recording if you dismissed the notification banner.</li>
              <li><code>wishradar_synced_&lt;userId&gt;</code> (localStorage): Per-account saved-list synchronization marker.</li>
              <li><code>wishradar_free_v5</code>, <code>wishradar_itad_deals_v2</code>, <code>wishradar_rawg_*</code>, <code>wishradar_rawg_search_*</code>, <code>wishradar_itad_search_*</code>, <code>wishradar_itad_price_v2_*</code>, and <code>wishradar_gaming_news</code> (sessionStorage): Cached catalog, search, price, and news data. Session caches are cleared when the tab closes; wishlist-derived price entries are cleared on sign-out.</li>
              <li><code>sb-*-auth-token</code> (localStorage): Secure authentication tokens managed by Supabase Auth client to keep you signed in.</li>
            </ul>
          </section>

          <section id="third-parties" className="wr-legal-section">
            <h2>4. Third-Party Services & IP Disclosures</h2>
            <p>
              When your browser fetches public game data or assets, certain third-party providers receive network
              requests (which inherently transmit your IP address to route the request):
            </p>
            <ul>
              <li><strong>Supabase:</strong> Cloud database, authentication, and Edge Functions. Stores user credentials and synced data under strict Row-Level Security (RLS).</li>
              <li><strong>Vercel:</strong> Web hosting provider and serverless Edge proxy for <code>/api/news</code> and <code>/api/itad-prices</code>.</li>
              <li><strong>Telegram:</strong> Delivery provider for optional bot alerts when you explicitly connect Telegram.</li>
              <li><strong>Google & Facebook:</strong> OAuth identity providers used only when you click "Continue with Google" or "Continue with Facebook".</li>
              <li><strong>RAWG API (api.rawg.io):</strong> Public game metadata, descriptions, and release dates.</li>
              <li><strong>IsThereAnyDeal (ITAD):</strong> Public price comparison and game deal feeds.</li>
              <li><strong>GamerPower & FreeToGame:</strong> Public free-game giveaway catalogs.</li>
              <li><strong>News RSS Providers (IGN, PC Gamer, GameSpot):</strong> Public gaming news articles.</li>
              <li><strong>Google Fonts:</strong> Web typography (Inter and Space Grotesk) loaded via Google CDN.</li>
              <li><strong>Image CDNs:</strong> Game box art and thumbnails hosted by Steam, Epic Games, RAWG, and store CDNs.</li>
            </ul>
            <p>
              <strong>Analytics & Ads:</strong> WishRadar has <strong>no analytics SDKs</strong>, no advertising trackers, and no third-party tracking pixels.
            </p>
          </section>

          <section id="no-sale" className="wr-legal-section">
            <h2>5. We Do Not Sell Personal Data</h2>
            <p>
              WishRadar does not sell, rent, monetize, or trade your personal data, email address, wishlist data,
              or Telegram identity with any third party, broker, or advertiser.
            </p>
          </section>

          <section id="retention" className="wr-legal-section">
            <h2>6. How Long We Keep Data</h2>
            <p>
              Your data is retained for as long as your account remains active.
            </p>
            <ul>
              <li>If you disconnect Telegram, your Telegram record is deleted immediately.</li>
              <li>If you delete your account, your profile, saved lists, alert configurations, and authentication credentials are purged permanently.</li>
              <li>Cached responses are treated as stale after their time-to-live; some cached records remain in browser storage until replaced or the tab closes. Telegram link codes expire after 15 minutes, but their database rows remain until a new code replaces them or the account is deleted.</li>
            </ul>
          </section>

          <section id="your-rights" className="wr-legal-section">
            <h2>7. Your Choices & Rights</h2>
            <p>You have full control over your personal data at all times:</p>
            <ul>
              <li><strong>Access & Review:</strong> View all saved games, custom avatar, and linked Telegram identity directly on your <button type="button" className="wr-legal-link" onClick={() => onNavigate?.('account')}>Account page</button>.</li>
              <li><strong>Correction:</strong> Update your display name, avatar, and alert thresholds at any time.</li>
              <li><strong>Withdraw Consent:</strong> Disconnect Telegram in one click from the Telegram card.</li>
              <li><strong>Account Deletion:</strong> Use the self-serve "Delete my account" option on the Account page or visit our <button type="button" className="wr-legal-link" onClick={() => onNavigate?.('data-deletion')}>Data Deletion page</button>.</li>
            </ul>
          </section>

          <section id="security" className="wr-legal-section">
            <h2>8. Security Measures</h2>
            <p>We implement realistic, modern technical defenses:</p>
            <ul>
              <li><strong>Row-Level Security (RLS):</strong> Enforced at the Postgres database engine level. Users can only query or mutate their own records.</li>
              <li><strong>HTTPS / TLS:</strong> All network transport between your browser, Vercel, Supabase, and external APIs is encrypted with modern TLS.</li>
              <li><strong>Zero Plaintext Passwords:</strong> Passwords are encrypted and handled exclusively by Supabase Auth.</li>
            </ul>
          </section>

          <section id="children" className="wr-legal-section">
            <h2>9. Age Requirement &amp; Children</h2>
            <p>
              WishRadar is for people aged 18 or older. If you are under 18, please do not create an account.
              If we learn an account was created by anyone under 18, we will delete it promptly upon notification.
            </p>
          </section>

          <section id="regional" className="wr-legal-section">
            <h2>10. Regional Rights (India, EU & UK)</h2>
            <p>
              If you reside in India (under the Digital Personal Data Protection Act framework) or in the European Union / United Kingdom
              (under GDPR/UK GDPR), you are entitled to request access to, correction of, or erasure of your personal data.
              You may exercise these rights automatically in your account dashboard or by emailing{' '}
              <a href={`mailto:${SITE_INFO.contactEmail}`} className="wr-legal-link">
                {SITE_INFO.contactEmail}
              </a>.
            </p>
          </section>

          <section id="changes" className="wr-legal-section">
            <h2>11. Changes to This Policy</h2>
            <p>
              If we make material changes to how we process personal data, we will update the "Last updated" date at the top
              of this page. We encourage you to review this policy periodically.
            </p>
          </section>
        </article>
      </div>
    </div>
  )
}
