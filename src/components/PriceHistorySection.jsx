import { useMemo, useState } from 'react'
import { SkeletonBlock } from './Skeleton'
import { InfoIcon } from './icons'
import { formatDealPrice } from '../lib/dealsData'
import { computePriceVerdict } from '../lib/priceHistory'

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
  const width = 340
  const height = 64
  const padX = 6
  const padY = 8

  if (!Array.isArray(points) || points.length < 2) {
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

  return { width, height, coords, linePoints, areaPoints, minVal, maxVal }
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

  const lastPoint = chart?.coords?.[chart.coords.length - 1] || null

  const srSummary = useMemo(() => {
    if (!historyLow && points.length === 0) return 'Price history unavailable.'
    const lowStr = historyLow ? formatDealPrice(historyLow.price) : 'unavailable'
    const curStr =
      effectiveCurrentPrice != null ? formatDealPrice(effectiveCurrentPrice) : 'unavailable'
    return `Lowest valid INR price across tracked stores: lowest recorded price ${lowStr}${historyLow?.store ? ` on ${historyLow.store}` : ''}, current price ${curStr}, verdict: ${verdict.label}. ${verdict.detail}`
  }, [historyLow, points.length, effectiveCurrentPrice, verdict])

  return (
    <section className="gdm-hist" aria-label="Price history">
      <div className="gdm-hist__head">
        <span>PRICE HISTORY · 12 MONTHS</span>
        {effectiveCurrentPrice != null && (
          <span className="gdm-hist__now">Now {formatDealPrice(effectiveCurrentPrice)}</span>
        )}
      </div>

      {loading ? (
        <div aria-busy="true" aria-label="Loading price history" style={{ marginTop: 8 }}>
          <SkeletonBlock height="64px" radius="8px" />
        </div>
      ) : error ? (
        <p className="gdm-hist__err" role="status">
          <span>Price history unavailable right now</span>
          {onRetry && (
            <button
              type="button"
              className="gdm-hist__retry"
              disabled={loading}
              onClick={() => {
                if (!loading) onRetry()
              }}
            >
              Retry
            </button>
          )}
        </p>
      ) : unmatched || (!historyLow && points.length === 0) ? (
        <div style={{ marginTop: 8 }}>
          <p className="gdm-notice">
            <InfoIcon size={15} />
            <span>
              {unmatched
                ? 'Price history unavailable — no store match found.'
                : 'No price history available yet.'}
            </span>
          </p>
        </div>
      ) : (
        <>
          {chart ? (
            <>
              <p className="sr-only">{srSummary}</p>
              <svg
                className="gdm-hist__svg"
                viewBox={`0 0 ${chart.width} ${chart.height}`}
                role="img"
                aria-label={srSummary}
                onMouseLeave={() => setHoverIdx(null)}
              >
                <defs>
                  <linearGradient id="gdm-hist-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#168CFF" stopOpacity="0.35" />
                    <stop offset="1" stopColor="#168CFF" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {chart.areaPoints && (
                  <polygon points={chart.areaPoints} fill="url(#gdm-hist-grad)" />
                )}
                {chart.coords.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#3AA0FF"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    points={chart.linePoints}
                  />
                )}
                {chart.coords.map((pt, idx) => (
                  <circle
                    key={`${pt.date}-${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={hoverIdx === idx ? 4.5 : idx === chart.coords.length - 1 ? 4 : 2.5}
                    fill={
                      hoverIdx === idx || idx === chart.coords.length - 1 ? '#FFC53D' : '#3AA0FF'
                    }
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setHoverIdx(idx)}
                  />
                ))}
                {lastPoint && chart.coords.length === 1 && (
                  <circle cx={lastPoint.x} cy={lastPoint.y} r="4" fill="#FFC53D" />
                )}
              </svg>
            </>
          ) : (
            <p className="gdm-notice" style={{ marginTop: 8 }}>
              <InfoIcon size={15} />
              <span>Not enough valid INR price history to plot a chart yet.</span>
            </p>
          )}

          <div className="gdm-hist__sub">
            <span className={`gdm-hist__verdict is-${verdict.status}`}>
              {activePoint
                ? `${formatHistoryDate(activePoint.date)}: ${formatDealPrice(activePoint.price)}${activePoint.store ? ` (${activePoint.store})` : ''}`
                : verdict.label}
            </span>
            {historyLow && (
              <span>Low {formatDealPrice(historyLow.price)}</span>
            )}
          </div>
        </>
      )}
    </section>
  )
}
