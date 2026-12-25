import { formatDealPrice } from './dealsData.js'
import { getIndiaStoreMeta } from './indiaStores.js'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isValidItadUuid(id) {
  return typeof id === 'string' && UUID_REGEX.test(id.trim())
}

function toIsoDate(timestamp) {
  if (!timestamp) return null
  const ms = Date.parse(timestamp)
  if (!Number.isFinite(ms)) return null
  return new Date(ms).toISOString().slice(0, 10)
}

function toWeekStartDate(isoDate) {
  const ms = Date.parse(`${isoDate}T00:00:00.000Z`)
  if (!Number.isFinite(ms)) return isoDate
  const d = new Date(ms)
  const day = d.getUTCDay() // 0 = Sun .. 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day
  d.setUTCDate(d.getUTCDate() + diffToMonday)
  return d.toISOString().slice(0, 10)
}

export function normalizeRawHistoryEntries(rawEntries = []) {
  if (!Array.isArray(rawEntries)) return []
  const normalized = []
  for (const entry of rawEntries) {
    const rawCurrency = entry?.deal?.price?.currency ?? entry?.price?.currency
    if (rawCurrency != null && String(rawCurrency).trim().toUpperCase() !== 'INR') {
      continue
    }
    const shopId = entry?.shop?.id
    const rawShopName = String(entry?.shop?.name || '').trim()
    if (shopId != null || rawShopName) {
      const meta = getIndiaStoreMeta(shopId, rawShopName)
      if (!meta.allowlisted) continue
    }
    const amount = Number(entry?.deal?.price?.amount ?? entry?.price?.amount)
    const timestamp = entry?.timestamp || entry?.deal?.timestamp
    const date = toIsoDate(timestamp)
    if (!Number.isFinite(amount) || amount < 0 || !date) continue
    const store = rawShopName || 'Store'
    normalized.push({
      date,
      ms: Date.parse(timestamp),
      price: amount,
      store,
    })
  }
  normalized.sort((a, b) => a.ms - b.ms)
  return normalized
}

export function reduceHistoryPoints(rawEntries = [], { maxPoints = 60 } = {}) {
  const entries = normalizeRawHistoryEntries(rawEntries)
  if (entries.length === 0) return []

  // Group by day taking the lowest price across stores
  const byDay = new Map()
  for (const item of entries) {
    const existing = byDay.get(item.date)
    if (!existing || item.price < existing.price) {
      byDay.set(item.date, { date: item.date, price: item.price, store: item.store })
    }
  }
  let points = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))

  // If more than maxPoints days, aggregate by week taking the best price per week
  if (points.length > maxPoints) {
    const byWeek = new Map()
    for (const pt of points) {
      const weekKey = toWeekStartDate(pt.date)
      const existing = byWeek.get(weekKey)
      if (!existing || pt.price < existing.price) {
        byWeek.set(weekKey, { date: weekKey, price: pt.price, store: pt.store })
      }
    }
    points = [...byWeek.values()].sort((a, b) => a.date.localeCompare(b.date))
  }

  // Safety cap if still above maxPoints
  if (points.length > maxPoints) {
    const step = points.length / maxPoints
    const sampled = []
    for (let i = 0; i < maxPoints; i++) {
      sampled.push(points[Math.min(points.length - 1, Math.floor(i * step))])
    }
    points = sampled
  }

  return points.map(({ date, price, store }) => ({ date, price, store }))
}

export function extractHistoryLow(historyLowResponse, rawEntries = []) {
  if (Array.isArray(historyLowResponse) && historyLowResponse.length > 0) {
    const lowObj = historyLowResponse[0]?.low || historyLowResponse[0]?.lows?.[0] || null
    const lowCurrency = lowObj?.price?.currency
    const isInr =
      lowCurrency == null || String(lowCurrency).trim().toUpperCase() === 'INR'
    const lowShopId = lowObj?.shop?.id
    const lowShopName = String(lowObj?.shop?.name || '').trim()
    const isAllowedShop =
      (!lowShopName && lowShopId == null) ||
      getIndiaStoreMeta(lowShopId, lowShopName).allowlisted
    const amount = Number(lowObj?.price?.amount)
    const date = toIsoDate(lowObj?.timestamp)
    if (isInr && isAllowedShop && Number.isFinite(amount) && amount >= 0) {
      return {
        price: amount,
        store: lowShopName || 'Store',
        date: date || null,
      }
    }
  }

  const entries = normalizeRawHistoryEntries(rawEntries)
  if (entries.length === 0) return null
  let minEntry = entries[0]
  for (const e of entries) {
    if (e.price < minEntry.price) minEntry = e
  }
  return {
    price: minEntry.price,
    store: minEntry.store,
    date: minEntry.date,
  }
}

export function extractLatestBestPrice(rawEntries = []) {
  const entries = normalizeRawHistoryEntries(rawEntries)
  if (entries.length === 0) return null
  const latestDate = entries[entries.length - 1].date
  let best = null
  for (const e of entries) {
    if (e.date === latestDate && (!best || e.price < best.price)) {
      best = e
    }
  }
  return best ? { price: best.price, store: best.store, date: best.date } : null
}

export const VERDICT_RULE_TEXT =
  'Good price now when at or within 10% of the lowest recorded price.'

export function computePriceVerdict({ currentPrice, historyLowPrice }) {
  const current = Number(currentPrice)
  const low = Number(historyLowPrice)
  if (
    currentPrice == null ||
    historyLowPrice == null ||
    !Number.isFinite(current) ||
    !Number.isFinite(low) ||
    current < 0 ||
    low < 0
  ) {
    return {
      status: 'unknown',
      label: 'Price comparison unavailable',
      detail: 'Current or historical price is unavailable.',
      rule: VERDICT_RULE_TEXT,
      percentAbove: null,
      amountAbove: null,
    }
  }

  if (low === 0) {
    if (current === 0) {
      return {
        status: 'good',
        label: 'Good price now',
        detail: 'Free right now (matches lowest recorded price)',
        rule: VERDICT_RULE_TEXT,
        percentAbove: 0,
        amountAbove: 0,
      }
    }
    return {
      status: 'wait',
      label: 'Wait',
      detail: `Previously free · currently ${formatDealPrice(current)}`,
      rule: VERDICT_RULE_TEXT,
      percentAbove: null,
      amountAbove: current,
    }
  }

  if (current <= low) {
    return {
      status: 'good',
      label: 'Good price now',
      detail: 'Matches the lowest recorded price',
      rule: VERDICT_RULE_TEXT,
      percentAbove: 0,
      amountAbove: 0,
    }
  }

  const ratio = (current - low) / low
  const percentAbove = Math.round(ratio * 100)
  const amountAbove = current - low

  if (ratio <= 0.1) {
    return {
      status: 'good',
      label: 'Good price now',
      detail: `${percentAbove}% above lowest (${formatDealPrice(amountAbove)} more)`,
      rule: VERDICT_RULE_TEXT,
      percentAbove,
      amountAbove,
    }
  }

  return {
    status: 'wait',
    label: 'Wait',
    detail: `${percentAbove}% above lowest (+${formatDealPrice(amountAbove)})`,
    rule: VERDICT_RULE_TEXT,
    percentAbove,
    amountAbove,
  }
}

export async function fetchGamePriceHistory(itadId, signal) {
  if (!isValidItadUuid(itadId)) {
    return { status: 'unmatched', points: [], historyLow: null, latestBestPrice: null }
  }
  const response = await fetch(`/api/itad-history?id=${encodeURIComponent(itadId.trim())}`, {
    method: 'GET',
    signal,
  })
  const contentType = response.headers?.get?.('content-type') || ''
  const isJson = contentType.toLowerCase().includes('application/json')

  if (response.status === 404 && isJson) {
    const data = await response.json().catch(() => null)
    if (
      data &&
      (data.status === 'no_history' || data.status === 'unmatched' || Array.isArray(data.points))
    ) {
      return {
        status: data.status === 'unmatched' ? 'unmatched' : 'no_history',
        points: [],
        historyLow: null,
        latestBestPrice: null,
      }
    }
  }
  if (!response.ok) {
    const err = new Error(`Price history unavailable (${response.status})`)
    err.status = response.status
    throw err
  }
  if (!isJson) {
    throw new Error('Price history returned a non-JSON response')
  }
  const data = await response.json()
  const points = Array.isArray(data?.points) ? data.points : []
  const historyLow = data?.historyLow || null
  return {
    status: points.length > 0 || historyLow ? 'ok' : 'no_history',
    itadId: data?.itadId || itadId,
    currency: data?.currency || 'INR',
    historyLow,
    latestBestPrice: data?.latestBestPrice || null,
    points,
  }
}
