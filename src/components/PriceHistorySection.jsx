import { useMemo, useState } from 'react'
import { SkeletonBlock } from './Skeleton'
import { AlertTriangleIcon, CheckIcon, InfoIcon } from './icons'
import { formatDealPrice } from '../lib/dealsData'
import { computePriceVerdict, VERDICT_RULE_TEXT } from '../lib/priceHistory'

function formatHistoryDate(isoDate) {
  if (!isoDate) return ''
  const ms = Date.parse(`${isoDate}T00:00:00.000Z`)
  if (!Number.isFinite(ms)) return isoDate
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms))
}

function buildChartGeometry(points, historyLowPrice) {
  const width = 320
  const height = 88
  const padX = 8
  const padY = 10

  if (!Array.isArray(points) || points.length === 0) {
    return null
  }

  const prices = points.map((p) => p.price)
  if (Number.isFinite(historyLowPrice)) {
    prices.push(historyLowPrice)
  }
  const minVal = Math.min(...prices)
  const maxVal = Math.max(...prices)
  const span = maxVal - minVal || Math.max(maxVal * 0.1, 1)

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2)
    const y =
      padY + (1 - (pt.price - minVal) / span) * (height - padY * 2)
    return { ...pt, x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) }
  })

  const linePoints = coords.map((c) => `${c.x},${c.y}`).join(' ')
  const areaPoints =
    coords.length > 1
      ? `${coords[0].x},${height} ${linePoints} ${coords[coords.length - 1].x},${height}`
      : ''

  const lowY = Number.isFinite(historyLowPrice)
    ? Number((padY + (1 - (historyLowPrice - minVal) / span) * (height - padY * 2)).toFixed(1))
    : null

  return { width, height, coords, linePoints, areaPoints, lowY, minVal, maxVal }
}

export default function PriceHistorySection({
  loading = false,
  error = null,
  history = null,
  currentPrice = null,
  unmatched = false,
  onRetry,
}) {
  const [hoverIdx, setHoverIdx] = useState(null)

  const points = useMemo(() => history?.points || [], [history])
  const historyLow = history?.historyLow || null
  const effectiveCurrentPrice =
    currentPrice != null && Number.isFinite(Number(currentPrice))
      ? Number(currentPrice)
      : history?.latestBestPrice?.price ?? null

  const verdict = useMemo(
    () =>
      computePriceVerdict({
        currentPrice: effectiveCurrentPrice,
        historyLowPrice: historyLow?.price ?? null,
      }),
    [effectiveCurrentPrice, historyLow]
  )

  const chart = useMemo(
    () => buildChartGeometry(points, historyLow?.price ?? null),
    [points, historyLow]
  )

  const activePoint =
    hoverIdx != null && chart?.coords?.[hoverIdx] ? chart.coords[hoverIdx] : null

  const srSummary = useMemo(() => {
    if (!historyLow && points.length === 0) return 'Price history unavailable.'
    const lowStr = historyLow ? formatDealPrice(historyLow.price) : 'unavailable'
    const curStr = effectiveCurrentPrice != null ? formatDealPrice(effectiveCurrentPrice) : 'unavailable'
    return `Price history summary: lowest recorded price ${lowStr}${historyLow?.store ? ` on ${historyLow.store}` : ''}, current price ${curStr}, verdict: ${verdict.label}. ${verdict.detail}`
  }, [historyLow, points.length, effectiveCurrentPrice, verdict])

  return (
    <section className="game-modal-history" aria-label="Price history">
      <div className="game-modal-history__header">
        <span className="game-modal-stores-label">Price history (12 months)</span>
        {!loading && !error && historyLow && (
          <span className="game-modal-history__low">
            Lowest ever: <strong>{formatDealPrice(historyLow.price)}</strong>
            {historyLow.store ? ` on ${historyLow.store}` : ''}
            {historyLow.date ? ` (${formatHistoryDate(historyLow.date)})` : ''}
          </span>
        )}
      </div>

      {loading ? (
        <div className="game-modal-history__skeleton" aria-busy="true" aria-label="Loading price history">
          <SkeletonBlock height="34px" radius="8px" />
          <SkeletonBlock height="92px" radius="10px" />
        </div>
      ) : error ? (
        <div className="game-modal-history__empty">
          <p className="game-modal-notice-text game-modal-notice-text--error">
            <AlertTriangleIcon size={15} />
            <span>{error}</span>
          </p>
          {onRetry && (
            <button type="button" className="wr-chip game-modal-retry-btn" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      ) : unmatched || (!historyLow && points.length === 0) ? (
        <div className="game-modal-history__empty">
          <p className="game-modal-notice-text">
            <InfoIcon size={15} />
            <span>
              {unmatched
                ? 'Price history is unavailable because no store match was found for this game.'
                : 'No recorded price history is available for this game yet.'}
            </span>
          </p>
        </div>
      ) : (
        <div className="game-modal-history__content">
          <div className={`game-modal-verdict is-${verdict.status}`}>
            <div className="game-modal-verdict__main">
              {verdict.status === 'good' ? (
                <CheckIcon size={15} aria-hidden="true" />
              ) : (
                <InfoIcon size={15} aria-hidden="true" />
              )}
              <strong className="game-modal-verdict__label">{verdict.label}</strong>
              <span className="game-modal-verdict__detail">{verdict.detail}</span>
            </div>
            <p className="game-modal-verdict__rule">{VERDICT_RULE_TEXT}</p>
          </div>

          {chart && (
            <div className="game-modal-history__chart-wrap">
              <p className="sr-only">{srSummary}</p>
              <div className="game-modal-history__chart-meta">
                <span>
                  {activePoint
                    ? `${formatHistoryDate(activePoint.date)}: ${formatDealPrice(activePoint.price)} (${activePoint.store})`
                    : `${formatHistoryDate(points[0]?.date)} – ${formatHistoryDate(points[points.length - 1]?.date)}`}
                </span>
                <span>
                  Range: {formatDealPrice(chart.minVal)} – {formatDealPrice(chart.maxVal)}
                </span>
              </div>
              <svg
                className="game-modal-history__svg"
                viewBox={`0 0 ${chart.width} ${chart.height}`}
                role="img"
                aria-label={srSummary}
                onMouseLeave={() => setHoverIdx(null)}
              >
                {chart.lowY != null && (
                  <line
                    x1="0"
                    y1={chart.lowY}
                    x2={chart.width}
                    y2={chart.lowY}
                    className="game-modal-history__low-line"
                  />
                )}
                {chart.areaPoints && (
                  <polygon points={chart.areaPoints} className="game-modal-history__area" />
                )}
                {chart.coords.length > 1 && (
                  <polyline
                    fill="none"
                    points={chart.linePoints}
                    className="game-modal-history__line"
                  />
                )}
                {chart.coords.map((pt, idx) => (
                  <circle
                    key={`${pt.date}-${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={hoverIdx === idx ? 4 : chart.coords.length === 1 ? 4 : 2.2}
                    className={`game-modal-history__dot ${hoverIdx === idx ? 'is-active' : ''}`}
                    onMouseEnter={() => setHoverIdx(idx)}
                  />
                ))}
              </svg>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
