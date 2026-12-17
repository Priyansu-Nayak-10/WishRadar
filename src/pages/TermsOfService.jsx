import { SITE_INFO } from '../data/siteInfo.js'
import '../styles/legalPages.css'

export default function TermsOfService({ onNavigate }) {
  const tocItems = [
    { id: 'acceptance', title: '1. Acceptance of Terms' },
    { id: 'service', title: '2. The Service & Accuracy' },
    { id: 'accounts', title: '3. Accounts & Acceptable Use' },
    { id: 'alerts', title: '4. Telegram Alerts Disclaimer' },
    { id: 'trademarks', title: '5. Intellectual Property & Trademarks' },
    { id: 'warranty', title: '6. No Warranty (As-Is)' },
    { id: 'liability', title: '7. Limitation of Liability' },
    { id: 'termination', title: '8. Termination & Deletion' },
    { id: 'governing-law', title: '9. Governing Law' },
    { id: 'changes', title: '10. Changes to Terms' },
    { id: 'contact', title: '11. Contact Information' },
  ]

  return (
    <div className="wr-legal-page">
      <div className="wr-legal-container">
        {/* Table of contents */}
        <nav className="wr-legal-toc" aria-label="Terms of service table of contents">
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
            <h1>Terms of Service</h1>
            <div className="wr-legal-date">Last updated: {SITE_INFO.lastUpdated}</div>
          </header>

          <section id="acceptance" className="wr-legal-section">
            <h2>1. Acceptance of Terms</h2>
            <p>
              By accessing or using WishRadar ({SITE_INFO.url}), creating an account, or connecting our Telegram alert bot,
              you agree to be bound by these Terms of Service. If you do not agree with any part of these terms,
              please discontinue using the service.
            </p>
          </section>

          <section id="service" className="wr-legal-section">
            <h2>2. The Service & Pricing Accuracy</h2>
            <p>
              WishRadar provides free tracking of video game discounts, free game giveaways, upcoming releases,
              and seasonal gaming sales across PC, PlayStation, and Xbox ecosystems.
            </p>
            <p>
              <strong>Important Notice on Third-Party Data:</strong> Deal listings, discount percentages, giveaway expiry times,
              and game metadata are collected automatically from public third-party sources (including RAWG, IsThereAnyDeal, GamerPower,
              FreeToGame, Epic Games Store, and Steam). Prices and offers may expire, vary by currency/region, or change unexpectedly.
              <strong> Always verify the final price and conditions on the official store website before completing any purchase or claim.</strong>
              {' '}Some store links may be affiliate links. We may earn a commission at no extra cost to you.
            </p>
          </section>

          <section id="accounts" className="wr-legal-section">
            <h2>3. Accounts & Acceptable Use</h2>
            <p>
              WishRadar is for people aged 18 or older. If you are under 18, please do not create an account.
            </p>
            <p>
              You may browse public game listings as an unregistered guest. To sync libraries across devices and configure alerts,
              an account is required. When using WishRadar, you agree:
            </p>
            <ul>
              <li>To provide an accurate email address and maintain the confidentiality of your login credentials.</li>
              <li>Not to share your account or use automated bots, spiders, or scrapers to overwhelm or extract bulk data from WishRadar APIs.</li>
              <li>Not to attempt to bypass, circumvent, or disable any security features, authentication tokens, or rate limiters.</li>
              <li>Not to use the service for any unlawful, deceptive, or malicious activity.</li>
            </ul>
          </section>

          <section id="alerts" className="wr-legal-section">
            <h2>4. Telegram Alerts Disclaimer</h2>
            <p>
              Telegram notifications for price drops and free game windows are provided on a best-effort basis.
              Due to network latency, third-party store API rate limits, or Telegram platform downtime,
              we cannot guarantee delivery time or ensure that every flash sale or limited-quantity key giveaway will be alerted in time.
            </p>
          </section>

          <section id="trademarks" className="wr-legal-section">
            <h2>5. Intellectual Property & Trademarks</h2>
            <p>
              The WishRadar brand, interface design, code, and graphics are the property of {SITE_INFO.ownerName}.
            </p>
            <p>
              All game titles, trademarks, logos, screenshots, publisher names, and storefront trademarks (including Steam,
              Valve Corporation, Epic Games, PlayStation, Sony Interactive Entertainment, Xbox, Microsoft, GOG, and EA)
              belong to their respective owners. WishRadar is an independent aggregator and is <strong>not endorsed by,
              directly affiliated with, or sponsored by</strong> any game developer, publisher, or storefront.
            </p>
          </section>

          <section id="warranty" className="wr-legal-section">
            <h2>6. No Warranty (As-Is)</h2>
            <p>
              WishRadar is provided on an <strong>&quot;AS IS&quot;</strong> and <strong>&quot;AS AVAILABLE&quot;</strong> basis,
              without warranties of any kind, whether express, statutory, or implied, including but not limited to implied warranties of
              merchantability, fitness for a particular purpose, non-infringement, or uninterrupted availability.
            </p>
          </section>

          <section id="liability" className="wr-legal-section">
            <h2>7. Limitation of Liability</h2>
            <p>
              To the fullest extent permitted by applicable law, {SITE_INFO.ownerName} and WishRadar shall not be liable for
              any indirect, incidental, special, consequential, or punitive damages, or any loss of profits, data, or goodwill
              resulting from:
            </p>
            <ul>
              <li>Your use of or inability to access the service.</li>
              <li>Any pricing discrepancy, incorrect deal information, or expired giveaway listed on the site.</li>
              <li>Any purchase or transaction conducted on external third-party merchant websites.</li>
            </ul>
          </section>

          <section id="termination" className="wr-legal-section">
            <h2>8. Termination & Deletion</h2>
            <p>
              You may terminate your account at any time using the self-serve deletion tool on the{' '}
              <button type="button" className="wr-legal-link" onClick={() => onNavigate?.('account')}>
                Account page
              </button>{' '}
              or by following our{' '}
              <button type="button" className="wr-legal-link" onClick={() => onNavigate?.('data-deletion')}>
                Data Deletion instructions
              </button>.
            </p>
            <p>
              We reserve the right to suspend or terminate accounts that violate these terms, engage in scraping, or attempt to disrupt
              the availability of the service.
            </p>
          </section>

          <section id="governing-law" className="wr-legal-section">
            <h2>9. Governing Law</h2>
            <p>
              These Terms of Service are governed by and construed in accordance with the laws of <strong>{SITE_INFO.governingCountry}</strong>,
              without regard to conflict of law provisions.
            </p>
          </section>

          <section id="changes" className="wr-legal-section">
            <h2>10. Changes to Terms</h2>
            <p>
              We may revise these Terms of Service as new features are introduced. Continued use of WishRadar following any
              posted updates constitutes your acceptance of the revised terms.
            </p>
          </section>

          <section id="contact" className="wr-legal-section">
            <h2>11. Contact Information</h2>
            <p>
              For legal inquiries, terms clarification, or general feedback, please email:{' '}
              <a href={`mailto:${SITE_INFO.contactEmail}`} className="wr-legal-link">
                {SITE_INFO.contactEmail}
              </a>
            </p>
          </section>
        </article>
      </div>
    </div>
  )
}
