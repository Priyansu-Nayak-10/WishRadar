import React from 'react'

const TOPIC_TOKEN_MAP = {
  announcements: { token: '--c-topic-announcements', soft: '--c-topic-announcements-soft', border: '--c-topic-announcements-border', label: 'Announcements' },
  'upcoming-releases': { token: '--c-topic-upcoming', soft: '--c-topic-upcoming-soft', border: '--c-topic-upcoming-border', label: 'Upcoming' },
  'updates-patches': { token: '--c-topic-updates', soft: '--c-topic-updates-soft', border: '--c-topic-updates-border', label: 'Updates & patches' },
  reviews: { token: '--c-topic-reviews', soft: '--c-topic-reviews-soft', border: '--c-topic-reviews-border', label: 'Reviews' },
  esports: { token: '--c-topic-esports', soft: '--c-topic-esports-soft', border: '--c-topic-esports-border', label: 'Esports' },
  'gaming-tech': { token: '--c-topic-tech', soft: '--c-topic-tech-soft', border: '--c-topic-tech-border', label: 'Gaming tech' },
  'rumours-leaks': { token: '--c-topic-rumours', soft: '--c-topic-rumours-soft', border: '--c-topic-rumours-border', label: 'Rumours' },
  events: { token: '--c-topic-events', soft: '--c-topic-events-soft', border: '--c-topic-events-border', label: 'Events' },
  'industry-developers': { token: '--c-topic-industry', soft: '--c-topic-industry-soft', border: '--c-topic-industry-border', label: 'Developers' },
  controversies: { token: '--c-topic-controversies', soft: '--c-topic-controversies-soft', border: '--c-topic-controversies-border', label: 'Controversy' },
  community: { token: '--c-topic-community', soft: '--c-topic-community-soft', border: '--c-topic-community-border', label: 'Community' },
  news: { token: '--c-topic-news', soft: '--c-topic-news-soft', border: '--c-topic-news-border', label: 'Gaming news' },
}

function RadarWatermark({ size = 160 }) {
  return (
    <svg
      className="news-topic-tile__radar"
      viewBox="0 0 100 100"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <circle cx="50" cy="50" r="45" strokeDasharray="3 3" />
      <circle cx="50" cy="50" r="30" />
      <circle cx="50" cy="50" r="15" />
      <line x1="50" y1="5" x2="50" y2="95" strokeLinecap="round" />
      <line x1="5" y1="50" x2="95" y2="50" strokeLinecap="round" />
      <circle cx="50" cy="50" r="2.5" fill="currentColor" />
    </svg>
  )
}

function getMonogram(source = '') {
  if (!source) return 'WR'
  const words = source.trim().split(/\s+/)
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

export default function NewsTopicTile({
  topic = 'news',
  variant = 'card',
  source = '',
  className = '',
}) {
  const meta = TOPIC_TOKEN_MAP[topic] || TOPIC_TOKEN_MAP.news
  const watermarkSize = variant === 'hero' ? 280 : variant === 'thumb' ? 90 : 160
  const displaySource = source || 'WishRadar News'
  const monogram = getMonogram(source)

  return (
    <div
      className={`news-topic-tile news-topic-tile--${variant} ${className}`.trim()}
      aria-hidden="true"
      style={{
        '--tile-accent': `var(${meta.token})`,
        '--tile-soft': `var(${meta.soft})`,
        '--tile-border': `var(${meta.border})`,
      }}
    >
      <RadarWatermark size={watermarkSize} />
      <div className="news-topic-tile__content">
        {variant === 'thumb' ? (
          <span className="news-topic-tile__monogram">{monogram}</span>
        ) : (
          <>
            <span className="news-topic-tile__topic-kicker">{meta.label}</span>
            <span className="news-topic-tile__source-name">{displaySource}</span>
          </>
        )}
      </div>
      <div className="news-topic-tile__accent-line" />
    </div>
  )
}
