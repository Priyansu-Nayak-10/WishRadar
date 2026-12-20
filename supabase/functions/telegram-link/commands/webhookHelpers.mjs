export async function sendTelegramApiCall({
  fetchImpl = fetch,
  token,
  method,
  body,
  bot = 'main',
  logErrorFn,
} = {}) {
  if (!token) {
    return { ok: false, skipped: true }
  }
  try {
    const response = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await response.json().catch(() => ({}))
    if (
      response.status === 400 &&
      String(data?.description || '').toLowerCase().includes('message is not modified')
    ) {
      return { ok: true, notModified: true }
    }
    if (!response.ok || data?.ok === false) {
      const msg = `Telegram ${method} failed (${response.status}) on ${bot}`
      console.warn(`[telegram-link] ${msg}`)
      if (logErrorFn) await logErrorFn(msg)
      return { ok: false, status: response.status }
    }
    return { ok: true, data }
  } catch {
    const msg = `Telegram ${method} network error on ${bot}`
    console.warn(`[telegram-link] ${msg}`)
    if (logErrorFn) await logErrorFn(msg)
    return { ok: false, status: 0 }
  }
}

export function createPerChatThrottle({ windowMs = 60_000 } = {}) {
  const lastByChat = new Map()
  return {
    shouldLog(chatKey, now = Date.now()) {
      for (const [key, ts] of lastByChat) {
        if (now - ts >= windowMs) {
          lastByChat.delete(key)
        }
      }
      const key = String(chatKey ?? 'unknown')
      const prev = lastByChat.get(key)
      if (prev !== undefined && now - prev < windowMs) {
        return false
      }
      lastByChat.set(key, now)
      return true
    },
    size: () => lastByChat.size,
  }
}

export async function fetchPaginatedRows({
  fetchRange,
  pageSize = 1000,
  maxPages = 10,
} = {}) {
  const rows = []
  let partial = false
  for (let page = 0; page < maxPages; page++) {
    const from = page * pageSize
    const to = from + pageSize - 1
    const chunk = await fetchRange(from, to)
    if (!Array.isArray(chunk) || chunk.length === 0) {
      break
    }
    rows.push(...chunk)
    if (chunk.length < pageSize) {
      break
    }
    if (page === maxPages - 1) {
      partial = true
    }
  }
  return { rows, partial }
}
