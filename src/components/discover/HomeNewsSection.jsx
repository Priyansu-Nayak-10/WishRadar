import SafeImage from '../SafeImage'
import { HomeNewsSkeleton } from '../Skeleton'
import { cleanNewsText, formatNewsRelativeTime } from '../../lib/newsHelpers'

export default function HomeNewsSection({
  news,
  showNewsSkeleton,
  newsError,
  onRetryNews,
  onNavigate,
  newsPanelRef,
}) {
  return (
    <section className="discover-section home-news-grid" ref={newsPanelRef}>
      <div className="lr-section-heading">
        <div className="lr-section-heading__copy">
          <span className="lr-section-heading__kicker">LATEST FROM THE INDUSTRY</span>
          <h2>Latest <strong>News</strong></h2>
        </div>
        <button type="button" className="lr-button lr-button--ghost" onClick={() => onNavigate('news')}>View All</button>
      </div>
      {showNewsSkeleton ? (
        <HomeNewsSkeleton />
      ) : newsError && (news?.length || 0) === 0 ? (
        <div className="home-side-card__status" role="alert">
          <p>Could not load gaming news right now.</p>
          <button
            type="button"
            className="lr-button lr-button--ghost"
            onClick={() => onRetryNews?.()}
          >
            Retry
          </button>
        </div>
      ) : (news?.length || 0) > 0 ? (
        <div className="home-news-layout">
          <article className="home-news-feature">
            {news[0].image ? (
              <SafeImage
                src={news[0].image}
                alt={cleanNewsText(news[0].title)}
                fallbackText="RADAR"
              />
            ) : (
              <div className="lr-art-fallback">RADAR</div>
            )}
            <div>
              <span>{news[0].source} {'\u00b7'} {formatNewsRelativeTime(news[0].publishedAt)}</span>
              <h3>{cleanNewsText(news[0].title)}</h3>
              <a href={news[0].link} target="_blank" rel="noopener noreferrer" className="lr-button lr-button--ghost">Read Full Story</a>
            </div>
          </article>
          <div className="home-news-small">
            {news.slice(1, 3).map((article) => {
              const headline = cleanNewsText(article.title)
              return (
                <article key={article.id || article.link}>
                  {article.image ? (
                    <SafeImage
                      src={article.image}
                      alt={headline}
                      fallbackText="RADAR"
                    />
                  ) : (
                    <div className="lr-art-fallback">RADAR</div>
                  )}
                  <div><span>{article.source} {'\u00b7'} {formatNewsRelativeTime(article.publishedAt)}</span><h3>{headline}</h3></div>
                  <a href={article.link} target="_blank" rel="noopener noreferrer" aria-label={`Read ${headline}`} />
                </article>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="lr-empty">No recent stories are available.</div>
      )}
    </section>
  )
}
