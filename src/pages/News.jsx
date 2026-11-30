import { useCallback, useEffect, useRef, useState } from 'react'
import SafeImage from '../components/SafeImage'
import NewsPlatformBadges from '../components/NewsPlatformBadges'
import NewsTopicTile from '../components/NewsTopicTile'
import { RotateCcwIcon } from '../components/icons'
import { loadSnapshot } from '../lib/snapshots'
import {
  cleanNewsText,
  fetchLiveNews,
  formatNewsRelativeTime,
  getNewsFreshnessState,
  NEWS_TOPIC_STYLE_MAP,
  readNewsCache,
  writeNewsCache,
} from '../lib/newsHelpers'

const PAGE_SIZE = 12
const AUTO_REFRESH_INTERVAL_MS = 60 * 60 * 1000 // 60 minutes
const EARLY_SNAPSHOT_TIMEOUT_MS = 2500 // 2.5s early snapshot threshold
const CLIENT_FETCH_BUDGET_MS = 9000 // 9s client timeout budget

function TopicTag({ topicId = 'news' }) {
  if (!topicId || topicId === 'news') return null
  const meta = NEWS_TOPIC_STYLE_MAP[topicId] || NEWS_TOPIC_STYLE_MAP.news
  return (
    <span
      className="news-topic-tag"
      style={{
        '--topic-color': `var(${meta.color})`,
        '--topic-soft': `var(${meta.soft})`,
        '--topic-border': `var(${meta.border})`,
      }}
    >
      {meta.label}
    </span>
  )
}

function NewsCoverageTags({ article, isHero = false }) {
  const coverageCount = Number(article?.coverageCount || 1)
  const isTrending = !isHero && coverageCount >= 3
  return (
    <span className="news-tags-group">
      {isHero && <span className="lr-badge lr-badge--lime">Top story</span>}
      {isTrending && <span className="lr-badge lr-badge--lime">Trending</span>}
      {coverageCount > 1 && (
        <span className="news-coverage-tag">Covered by {coverageCount} outlets</span>
      )}
    </span>
  )
}

function NewsSkeleton() {
  return (
    <div className="news-skeleton-layout" aria-busy="true" aria-label="Loading gaming news">
      <div className="news-feature-grid">
        <div className="lr-skeleton news-feature-skeleton" />
        <div className="news-trending-side">
          <div className="lr-skeleton news-trending-heading-skeleton" />
          {[0, 1, 2].map((idx) => (
            <div className="lr-skeleton news-trending-item-skeleton" key={idx} />
          ))}
        </div>
      </div>
      <div className="news-bottom-grid">
        {[0, 1, 2, 3].map((idx) => (
          <div className="lr-skeleton news-card-skeleton" key={idx} />
        ))}
      </div>
    </div>
  )
}

export default function News() {
  const [articles, setArticles] = useState([])
  const [generatedAt, setGeneratedAt] = useState('')
  const [fallbackUsed, setFallbackUsed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [now, setNow] = useState(() => Date.now())

  const lastFetchedRef = useRef(0)
  const activeFetchIdRef = useRef(0)

  const load = useCallback(async (forceRefresh = false) => {
    const fetchId = ++activeFetchIdRef.current
    setError('')

    // 1. Check unexpired sessionStorage cache on normal load when articles empty
    if (!forceRefresh) {
      const cached = readNewsCache()
      if (cached && Array.isArray(cached.articles) && cached.articles.length > 0) {
        setArticles(cached.articles)
        setGeneratedAt(cached.generatedAt || '')
        setFallbackUsed(Boolean(cached.fallbackUsed))
        setLoading(false)
        setRefreshing(false)
        lastFetchedRef.current = cached.time || Date.now()
        return
      }
    }

    setArticles((prev) => {
      if (prev.length === 0) setLoading(true)
      return prev
    })
    setRefreshing(true)

    // 2. Dual-stage fallback timer: if live takes > 2.5s, render snapshot early
    let earlyTimer = null
    earlyTimer = setTimeout(async () => {
      if (activeFetchIdRef.current !== fetchId) return
      try {
        const snapshot = await loadSnapshot('gaming-news', { refresh: forceRefresh })
        if (activeFetchIdRef.current === fetchId && snapshot?.articles?.length) {
          setArticles(snapshot.articles)
          setGeneratedAt(snapshot.generatedAt || '')
          setFallbackUsed(false) // Keep false so yellow warning pill doesn't show prematurely
          setLoading(false)
          // refreshing remains true so icon spins while live request is pending
        }
      } catch {
        // Snapshot failed; continue waiting for live
      }
    }, EARLY_SNAPSHOT_TIMEOUT_MS)

    try {
      const liveData = await fetchLiveNews({
        forceRefresh,
        timeoutMs: CLIENT_FETCH_BUDGET_MS,
      })
      clearTimeout(earlyTimer)
      if (activeFetchIdRef.current !== fetchId) return

      setArticles(liveData.articles)
      setGeneratedAt(liveData.generatedAt || new Date().toISOString())
      setFallbackUsed(false)
      setLoading(false)
      setRefreshing(false)
      lastFetchedRef.current = Date.now()
      writeNewsCache(liveData)
    } catch {
      clearTimeout(earlyTimer)
      if (activeFetchIdRef.current !== fetchId) return

      // Full client budget failed/timed out: use snapshot and mark fallbackUsed = true
      try {
        const snapshot = await loadSnapshot('gaming-news', { refresh: forceRefresh })
        if (activeFetchIdRef.current === fetchId && snapshot?.articles?.length) {
          setArticles(snapshot.articles)
          setGeneratedAt(snapshot.generatedAt || '')
          setFallbackUsed(true) // Now show yellow "Saved news from X ago" pill
          setLoading(false)
          setRefreshing(false)
          lastFetchedRef.current = Date.now()
          writeNewsCache({ ...snapshot, fallbackUsed: true })
          return
        }
      } catch {
        // Both failed
      }

      setArticles((prev) => {
        if (prev.length === 0) {
          setError('Gaming news could not load right now. Please try again.')
        }
        return prev
      })
      setFallbackUsed(true)
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    load(false)
  }, [load])

  // Freshness relative-time ticker: update every 60s without refetching
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now())
    }, 60000)
    return () => clearInterval(timer)
  }, [])

  // Auto-refresh: every 60 min while tab is open & visible, or upon visibilitychange
  useEffect(() => {
    const checkAndAutoRefresh = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'visible') return
      const elapsed = Date.now() - lastFetchedRef.current
      if (lastFetchedRef.current > 0 && elapsed >= AUTO_REFRESH_INTERVAL_MS) {
        load(true)
      }
    }

    const intervalId = setInterval(checkAndAutoRefresh, 60000)
    const handleVisibilityChange = () => {
      checkAndAutoRefresh()
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange)
    }

    return () => {
      clearInterval(intervalId)
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
    }
  }, [load])

  const freshness = getNewsFreshnessState({ generatedAt, fallbackUsed, now })

  const featured = articles[0] || null
  const trending = articles.slice(1, 4)
  const latestAll = articles.slice(4)
  const latestVisible = latestAll.slice(0, visibleCount)
  const hasMore = latestVisible.length < latestAll.length

  return (
    <section className="news-page news-redesign">
      <header className="news-page-header">
        <div>
          <span className="lr-section-heading__kicker">LATEST FROM THE INDUSTRY</span>
          <h1>Gaming <strong>News</strong></h1>
        </div>
        <div className="news-freshness">
          {!loading && freshness.pillLabel && (
            <span className={`news-freshness-pill news-freshness-pill--${freshness.tone}`}>
              {freshness.pillLabel}
            </span>
          )}
          {!loading && freshness.text && <span className="news-freshness-text">{freshness.text}</span>}
          {!loading && freshness.showReload && (
            <button
              type="button"
              className={`lr-button lr-button--ghost news-reload-btn ${refreshing ? 'is-spinning' : ''}`}
              onClick={() => load(true)}
              disabled={refreshing}
              aria-label="Refresh news"
              title="Refresh news"
            >
              <RotateCcwIcon size={16} className={refreshing ? 'is-spinning' : ''} />
            </button>
          )}
        </div>
      </header>

      {loading ? (
        <NewsSkeleton />
      ) : error ? (
        <div className="news-error-box" role="alert">
          <p>{error}</p>
          <button type="button" className="lr-button" onClick={() => load(true)}>
            Retry
          </button>
        </div>
      ) : !featured ? (
        <div className="news-error-box" role="alert">
          <p>No gaming stories available right now.</p>
          <button type="button" className="lr-button" onClick={() => load(true)}>
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="news-feature-grid">
            <article className="news-feature-hero">
              <SafeImage
                src={featured.image}
                alt={cleanNewsText(featured.title)}
                loading="eager"
                className="news-image"
                fallback={
                  <NewsTopicTile
                    topic={featured.topics?.[0]}
                    variant="hero"
                    source={featured.source}
                    className="news-image"
                  />
                }
              />
              <div className="news-feature-overlay" />
              <div className="news-feature-copy">
                <div className="news-feature-top-meta">
                  <span className="lr-badge lr-badge--lime">Top story</span>
                  <span className="news-feature-source-time">
                    {featured.source} · {formatNewsRelativeTime(featured.publishedAt)}
                  </span>
                </div>
                <h2>{cleanNewsText(featured.title)}</h2>
                <div className="news-feature-sub-meta">
                  <TopicTag topicId={featured.topics?.[0]} />
                  <NewsPlatformBadges platforms={featured.platforms} />
                  {Number(featured?.coverageCount || 1) > 1 && (
                    <span className="news-coverage-tag">Covered by {featured.coverageCount} outlets</span>
                  )}
                </div>
                {featured.summary && (
                  <p className="news-feature-summary">{cleanNewsText(featured.summary, 200)}</p>
                )}
                <div className="news-feature-actions">
                  <a
                    href={featured.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lr-button"
                    aria-label={`Read story: ${cleanNewsText(featured.title)} on ${featured.source} (opens in new tab)`}
                  >
                    Read story →
                    <span className="sr-only"> (opens in new tab)</span>
                  </a>
                </div>
              </div>
            </article>

            <aside className="news-trending-side" aria-label="Trending stories">
              <div className="lr-section-heading">
                <span className="lr-section-heading__kicker">MOST COVERED</span>
                <h2>Trending Now</h2>
              </div>
              {trending.map((article, idx) => {
                const headline = cleanNewsText(article.title)
                const relTime = formatNewsRelativeTime(article.publishedAt)
                return (
                  <article className="news-trending-item" key={article.id || article.link}>
                    <div className="news-trending-rank" aria-hidden="true">
                      {idx + 1}
                    </div>
                    <div className="news-trending-thumb">
                      <SafeImage
                        src={article.image}
                        alt={headline}
                        loading="lazy"
                        className="news-image"
                        fallback={
                          <NewsTopicTile
                            topic={article.topics?.[0]}
                            variant="thumb"
                            source={article.source}
                            className="news-image"
                          />
                        }
                      />
                    </div>
                    <div className="news-trending-copy">
                      <div className="news-trending-meta">
                        <span>{article.source} · {relTime}</span>
                      </div>
                      <h3>{headline}</h3>
                      <div className="news-trending-tags">
                        <TopicTag topicId={article.topics?.[0]} />
                        <NewsCoverageTags article={article} />
                      </div>
                    </div>
                    <a
                      href={article.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Read ${headline} on ${article.source}`}
                    />
                  </article>
                )
              })}
            </aside>
          </div>

          {latestVisible.length > 0 && (
            <section className="news-bottom-section" aria-label="Latest stories">
              <div className="lr-section-heading">
                <span className="lr-section-heading__kicker">FRESH FROM THE WIRE</span>
                <h2>Latest stories</h2>
              </div>
              <div className="news-bottom-grid">
                {latestVisible.map((article) => {
                  const headline = cleanNewsText(article.title)
                  const relTime = formatNewsRelativeTime(article.publishedAt)
                  return (
                    <article className="lr-news-card news-bottom-card" key={article.id || article.link}>
                      <div className="news-bottom-thumb">
                        <SafeImage
                          src={article.image}
                          alt={headline}
                          loading="lazy"
                          className="news-image"
                          fallback={
                            <NewsTopicTile
                              topic={article.topics?.[0]}
                              variant="card"
                              source={article.source}
                              className="news-image"
                            />
                          }
                        />
                      </div>
                      <div className="lr-news-card__body news-bottom-body">
                        <div className="news-card-badges">
                          <TopicTag topicId={article.topics?.[0]} />
                          <NewsPlatformBadges platforms={article.platforms} />
                        </div>
                        <h3 className="news-bottom-title">{headline}</h3>
                        {article.summary && (
                          <p className="news-bottom-summary">{cleanNewsText(article.summary, 200)}</p>
                        )}
                        <div className="news-card-meta">
                          <span>{article.source} · {relTime}</span>
                        </div>
                        <a
                          href={article.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lr-button lr-button--ghost news-bottom-cta"
                          aria-label={`Read story: ${headline} on ${article.source} (opens in new tab)`}
                        >
                          Read story →
                          <span className="sr-only"> (opens in new tab)</span>
                        </a>
                      </div>
                    </article>
                  )
                })}
              </div>
              {hasMore && (
                <div className="news-load-more-wrap">
                  <button
                    type="button"
                    className="lr-button lr-button--ghost news-load-more-btn"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  >
                    Load more stories ({latestAll.length - latestVisible.length} remaining)
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </section>
  )
}
