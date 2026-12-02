import { SITE_INFO } from '../data/siteInfo.js'
import '../styles/legalPages.css'

export default function DataDeletion({ onNavigate }) {
  const tocItems = [
    { id: 'overview', title: '1. Overview' },
    { id: 'method-self-serve', title: '2. Method 1: Self-Serve Deletion' },
    { id: 'method-email', title: '3. Method 2: Request by Email' },
    { id: 'what-is-deleted', title: '4. What Is Deleted' },
    { id: 'what-is-not-deleted', title: '5. What Is Retained' },
    { id: 'confirmation', title: '6. Confirmation Timeline' },
  ]

  return (
    <div className="wr-legal-page">
      <div className="wr-legal-container">
        {/* Table of contents */}
        <nav className="wr-legal-toc" aria-label="Data deletion instructions table of contents">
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
            <h1>User Data Deletion Instructions</h1>
            <div className="wr-legal-date">Last updated: {SITE_INFO.lastUpdated}</div>
          </header>

          <section id="overview" className="wr-legal-section">
            <h2>1. Overview</h2>
            <p>
              In accordance with privacy regulations and our commitment to transparency, you have the right to request
              complete deletion of your account and all associated personal data from WishRadar.
            </p>
            <p>
              We provide two simple, guaranteed ways to delete your data: immediate self-serve deletion through your account,
              or a written request by email.
            </p>
          </section>

          <section id="method-self-serve" className="wr-legal-section">
            <h2>2. Method 1: Instant Self-Serve Deletion (Recommended)</h2>
            <p>
              If you have access to your account, you can permanently delete your profile and all stored data immediately:
            </p>
            <ol>
              <li>
                Sign in to your account and go to the{' '}
                <button type="button" className="wr-legal-link" onClick={() => onNavigate?.('account')}>
                  Account settings page
                </button>.
              </li>
              <li>Scroll down to the <strong>Danger Zone / Delete Account</strong> card at the bottom.</li>
              <li>Click <strong>Delete my account</strong>.</li>
              <li>In the confirmation dialog, type <code>DELETE</code> to verify your intent, then click the red confirm button.</li>
              <li>
                Our secure server-side deletion engine executes immediately. Your account is erased, all linked database rows
                are purged, user-specific local lists, profile data, and wishlist-derived price caches are cleared, and you are logged out.
              </li>
            </ol>
          </section>

          <section id="method-email" className="wr-legal-section">
            <h2>3. Method 2: Request Deletion via Email</h2>
            <p>
              If you are unable to access your account or signed in via a social provider you no longer use,
              you may submit a deletion request via email:
            </p>
            <div className="wr-legal-card">
              <h4>Email Deletion Request Template:</h4>
              <p>
                <strong>To:</strong>{' '}
                <a href={`mailto:${SITE_INFO.contactEmail}`} className="wr-legal-link">
                  {SITE_INFO.contactEmail}
                </a><br />
                <strong>Subject:</strong> <code>Delete my WishRadar data</code><br />
                <strong>Send From:</strong> The exact email address linked to your WishRadar account.
              </p>
              <p style={{ marginBottom: 0 }}>
                <em>Note: For security and to protect accounts from unauthorized deletion, requests must originate from the verified account email address.</em>
              </p>
            </div>
          </section>

          <section id="what-is-deleted" className="wr-legal-section">
            <h2>4. What Data Is Permanently Deleted</h2>
            <p>
              When your deletion request is processed, the following items are purged permanently from our database:
            </p>
            <ul>
              <li><strong>User Authentication Record:</strong> Your user identity and credentials in Supabase Auth (<code>auth.users</code>).</li>
              <li><strong>Gamer Profile:</strong> Your display name and avatar selection (<code>public.profiles</code>).</li>
              <li><strong>Saved Games:</strong> All saved game library and wishlist entries (<code>public.saved_games</code>).</li>
              <li><strong>Telegram Connection:</strong> Your Telegram chat ID and username pairing (<code>public.telegram_connections</code>).</li>
              <li><strong>Alert Settings:</strong> Your customized discount sensitivity and platform filters (<code>public.notification_settings</code>).</li>
              <li><strong>Alert History:</strong> All recorded sent-alert rate-limiting logs (<code>public.sent_alerts</code>).</li>
              <li><strong>Temporary Codes:</strong> Any pending Telegram link verification codes (<code>public.telegram_link_codes</code>).</li>
              <li><strong>Client Storage:</strong> User-specific local lists, profile data, and wishlist-derived price caches on the device you initiate deletion from are immediately cleared. Public catalog caches and UI preferences may remain until their normal expiration or tab closure.</li>
            </ul>
          </section>

          <section id="what-is-not-deleted" className="wr-legal-section">
            <h2>5. What Is Retained</h2>
            <p>
              We do not retain backup copies or shadow copies of your personal data once deleted. The only records that may
              exist are transient server infrastructure access logs (e.g., standard HTTP request logs managed by Vercel or Supabase)
              which are automatically rotated and deleted on short retention cycles outside our direct application storage.
            </p>
          </section>

          <section id="confirmation" className="wr-legal-section">
            <h2>6. Confirmation Timeline</h2>
            <ul>
              <li><strong>Self-serve method:</strong> Deletion occurs in real time (within seconds).</li>
              <li><strong>Email method:</strong> Processed manually within 30 days of receiving your email. You will receive a written confirmation email once deletion is complete.</li>
            </ul>
          </section>
        </article>
      </div>
    </div>
  )
}
