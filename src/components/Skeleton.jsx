import { useEffect, useState } from 'react'

/**
 * Delays showing a loading skeleton by `delayMs` (default 150ms) so fast
 * cached/local responses never flicker. Turns off immediately when done.
 * On SSR (no window), returns `loading` directly for SSR skeleton parity.
 */
export function useDelayedLoading(loading, delayMs = 150) {
  const [visible, setVisible] = useState(() => (typeof window === 'undefined' ? Boolean(loading) : false))

  useEffect(() => {
    if (!loading) {
      setVisible(false)
      return undefined
    }
    const timer = setTimeout(() => {
      setVisible(true)
    }, delayMs)
    return () => clearTimeout(timer)
  }, [loading, delayMs])

  return loading ? visible : false
}

/**
 * Unified Skeleton Primitive Set for WishRadar.
 * Single solid-surface shimmer system (zero translucent glass layers),
 * respecting prefers-reduced-motion via designSystem.css.
 */

export function SkeletonBlock({
  className = '',
  width,
  height,
  radius,
  style,
  as: Tag = 'div',
}) {
  const mergedStyle = {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(radius !== undefined ? { borderRadius: radius } : {}),
    ...style,
  }

  return (
    <Tag
      className={`lr-skeleton wr-skel-block ${className}`.trim()}
      style={Object.keys(mergedStyle).length > 0 ? mergedStyle : undefined}
      aria-hidden="true"
    />
  )
}

export function HeroSkeleton() {
  return (
    <div
      className="home-hero-wrap home-hero-skeleton wr-skel-hero"
      aria-busy="true"
      aria-label="Loading featured deals"
    >
      <div className="home-hero-slide wr-skel-hero__slide">
        <div className="home-hero-overlay" aria-hidden="true" />
        <div className="home-hero-copy wr-skel-hero__copy">
          <SkeletonBlock className="wr-skel-hero__badge" />
          <SkeletonBlock className="wr-skel-hero__title" />
          <SkeletonBlock className="wr-skel-hero__title-sub" />
          <SkeletonBlock className="wr-skel-hero__meta" />
          <SkeletonBlock className="wr-skel-hero__cta" />
        </div>
      </div>
      <div className="home-hero-controls wr-skel-hero__dots" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((idx) => (
          <span key={idx} className={`home-hero-dot ${idx === 0 ? 'is-active' : ''}`}>
            <span className="home-hero-dot__inner" />
          </span>
        ))}
      </div>
    </div>
  )
}

export function FreeListSkeleton({ count = 5 }) {
  return (
    <div className="home-feature-free-list wr-skel-free-list" aria-busy="true" aria-label="Loading free games">
      {Array.from({ length: count }, (_, idx) => (
        <div className="home-feature-free wr-skel-free-row" key={idx} aria-hidden="true">
          <SkeletonBlock className="wr-skel-free-row__thumb" />
          <span className="home-feature-free__copy wr-skel-free-row__copy">
            <SkeletonBlock className="wr-skel-free-row__title" />
            <SkeletonBlock className="wr-skel-free-row__meta" />
          </span>
        </div>
      ))}
    </div>
  )
}

export function HomeNewsSkeleton() {
  return (
    <div className="home-news-layout wr-skel-home-news" aria-busy="true" aria-label="Loading latest news">
      <div className="home-news-feature wr-skel-home-news__feature" aria-hidden="true">
        <SkeletonBlock className="wr-skel-home-news__media" />
        <div className="wr-skel-home-news__copy">
          <SkeletonBlock className="wr-skel-home-news__meta" />
          <SkeletonBlock className="wr-skel-home-news__title" />
          <SkeletonBlock className="wr-skel-home-news__cta" />
        </div>
      </div>
      <div className="home-news-small" aria-hidden="true">
        {[0, 1].map((idx) => (
          <div className="wr-skel-home-news__small" key={idx}>
            <SkeletonBlock className="wr-skel-home-news__small-thumb" />
            <div className="wr-skel-home-news__small-copy">
              <SkeletonBlock className="wr-skel-home-news__small-meta" />
              <SkeletonBlock className="wr-skel-home-news__small-title" />
              <SkeletonBlock className="wr-skel-home-news__small-title-sub" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function NewsPageSkeleton() {
  return (
    <div className="news-skeleton-layout" aria-busy="true" aria-label="Loading gaming news">
      <div className="news-feature-grid">
        <div className="news-feature-skeleton wr-skel-news-feature" aria-hidden="true">
          <SkeletonBlock className="wr-skel-news-feature__media" />
          <div className="wr-skel-news-feature__body">
            <SkeletonBlock width="140px" height="12px" radius="6px" />
            <SkeletonBlock width="84%" height="24px" radius="6px" />
            <SkeletonBlock width="62%" height="24px" radius="6px" />
          </div>
        </div>
        <div className="news-trending-side" aria-hidden="true">
          <SkeletonBlock className="news-trending-heading-skeleton" />
          {[0, 1, 2].map((idx) => (
            <div className="news-trending-item-skeleton wr-skel-news-trending-row" key={idx}>
              <SkeletonBlock width="72px" height="54px" radius="8px" className="wr-skel-shrink-0" />
              <div className="wr-skel-stack">
                <SkeletonBlock width="86%" height="14px" radius="6px" />
                <SkeletonBlock width="58%" height="12px" radius="6px" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="news-bottom-grid" aria-hidden="true">
        {[0, 1, 2, 3].map((idx) => (
          <div className="news-card-skeleton wr-skel-news-card" key={idx}>
            <SkeletonBlock className="wr-skel-news-card__media" />
            <div className="wr-skel-news-card__body">
              <SkeletonBlock width="45%" height="12px" radius="6px" />
              <SkeletonBlock width="90%" height="16px" radius="6px" />
              <SkeletonBlock width="68%" height="16px" radius="6px" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ModalChipsSkeleton({ count = 3 }) {
  return (
    <div className="game-modal-chips-row" aria-busy="true">
      {Array.from({ length: count }, (_, idx) => (
        <SkeletonBlock
          key={idx}
          as="span"
          width="112px"
          height="32px"
          radius="10px"
          className="wr-skel-inline"
        />
      ))}
    </div>
  )
}

export function ModalPriceSkeleton() {
  return (
    <SkeletonBlock
      className="game-modal-price-skeleton"
      height="54px"
      radius="12px"
    />
  )
}

export function ListSyncSkeleton({ label = 'Syncing saved games' }) {
  return (
    <div className="list-sync-state" role="status" aria-busy="true" aria-label={label}>
      <SkeletonBlock className="list-sync-state__bar" />
    </div>
  )
}

export function TelegramCardSkeleton() {
  return (
    <div className="account-skeleton-stack" aria-busy="true" aria-label="Loading Telegram status">
      <SkeletonBlock width="60%" height="16px" radius="6px" />
      <SkeletonBlock width="160px" height="38px" radius="10px" />
    </div>
  )
}
