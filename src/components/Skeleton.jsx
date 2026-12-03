export function SkeletonBlock({
  width,
  height,
  radius,
  className = '',
  style,
  as: Tag = 'div',
  ...rest
}) {
  const mergedStyle = {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(radius !== undefined ? { borderRadius: radius } : {}),
    ...style,
  }

  return (
    <Tag
      className={`wr-skeleton ${className}`.trim()}
      style={Object.keys(mergedStyle).length > 0 ? mergedStyle : undefined}
      aria-hidden="true"
      {...rest}
    />
  )
}

export function HeroSkeleton() {
  return (
    <div className="home-hero-skeleton" aria-busy="true" aria-label="Loading featured deals">
      <div className="home-hero-skeleton__copy">
        <SkeletonBlock width="84px" height="22px" radius="999px" />
        <SkeletonBlock className="home-hero-skeleton__title" width="70%" height="36px" radius="10px" />
        <SkeletonBlock className="home-hero-skeleton__title-sub" width="44%" height="36px" radius="10px" />
        <div className="home-hero-skeleton__meta">
          <SkeletonBlock width="64px" height="24px" radius="8px" />
          <SkeletonBlock width="96px" height="24px" radius="8px" />
          <SkeletonBlock width="88px" height="24px" radius="8px" />
        </div>
        <SkeletonBlock className="home-hero-skeleton__cta" width="160px" height="46px" radius="12px" />
      </div>
      <SkeletonBlock className="home-hero-skeleton__dots" width="96px" height="28px" radius="9999px" />
    </div>
  )
}

export function FreeGamesListSkeleton({ count = 5 }) {
  return (
    <div className="home-feature-free-list" aria-busy="true" aria-label="Loading free games">
      {Array.from({ length: count }, (_, idx) => (
        <div className="home-feature-free home-feature-free--skeleton" key={`free-skel-${idx}`} aria-hidden="true">
          <SkeletonBlock width="72px" height="54px" radius="10px" />
          <span className="home-feature-free__copy">
            <SkeletonBlock width="82%" height="14px" radius="6px" />
            <SkeletonBlock width="52%" height="12px" radius="6px" />
          </span>
        </div>
      ))}
    </div>
  )
}

export function HomeNewsSkeleton() {
  return (
    <div className="home-news-layout" aria-busy="true" aria-label="Loading latest news">
      <div className="home-news-feature home-news-feature--skeleton" aria-hidden="true">
        <SkeletonBlock className="home-news-feature__skel-img" width="100%" height="100%" radius="0" />
        <div className="home-news-feature__skel-copy">
          <SkeletonBlock width="42%" height="12px" radius="6px" />
          <SkeletonBlock width="88%" height="20px" radius="8px" />
          <SkeletonBlock width="64%" height="20px" radius="8px" />
          <SkeletonBlock width="132px" height="36px" radius="10px" />
        </div>
      </div>
      <div className="home-news-small">
        {[0, 1].map((idx) => (
          <div className="home-news-small__skel-card" key={`home-news-skel-${idx}`} aria-hidden="true">
            <SkeletonBlock width="96px" height="72px" radius="10px" />
            <div className="home-news-small__skel-copy">
              <SkeletonBlock width="48%" height="11px" radius="6px" />
              <SkeletonBlock width="92%" height="14px" radius="6px" />
              <SkeletonBlock width="70%" height="14px" radius="6px" />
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
        <div className="news-feature-skeleton wr-news-page-skel-feature" aria-hidden="true">
          <div className="wr-news-page-skel-feature__copy">
            <SkeletonBlock width="140px" height="14px" radius="6px" />
            <SkeletonBlock width="86%" height="26px" radius="8px" />
            <SkeletonBlock width="62%" height="26px" radius="8px" />
            <SkeletonBlock width="78%" height="14px" radius="6px" />
          </div>
        </div>
        <div className="news-trending-side">
          <SkeletonBlock className="news-trending-heading-skeleton" width="120px" height="22px" radius="8px" />
          {[0, 1, 2].map((idx) => (
            <div className="news-trending-item-skeleton wr-news-page-skel-trending" key={idx} aria-hidden="true">
              <SkeletonBlock width="76px" height="58px" radius="8px" />
              <div className="wr-news-page-skel-trending__copy">
                <SkeletonBlock width="52%" height="11px" radius="6px" />
                <SkeletonBlock width="92%" height="14px" radius="6px" />
                <SkeletonBlock width="68%" height="14px" radius="6px" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="news-bottom-grid">
        {[0, 1, 2, 3].map((idx) => (
          <div className="news-card-skeleton wr-news-page-skel-card" key={idx} aria-hidden="true">
            <SkeletonBlock className="wr-news-page-skel-card__media" width="100%" radius="0" />
            <div className="wr-news-page-skel-card__copy">
              <SkeletonBlock width="44%" height="11px" radius="6px" />
              <SkeletonBlock width="90%" height="15px" radius="6px" />
              <SkeletonBlock width="66%" height="15px" radius="6px" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
