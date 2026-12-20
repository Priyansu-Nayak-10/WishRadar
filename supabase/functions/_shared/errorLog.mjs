export function sanitizeErrorText(value, maxLen = 500) {
  return String(value ?? 'Unknown error')
    .replace(/bot\d+:[A-Za-z0-9_-]+/g, 'bot[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/(?:api[_-]?key|apikey|secret|token|password)=[^\s&"']+/gi, '[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

export async function logError({
  supabaseUrl,
  serviceKey,
  job = 'unknown',
  message,
  fetchImpl = fetch,
} = {}) {
  if (!supabaseUrl || !serviceKey) return false
  const cleanJob = String(job || 'unknown').slice(0, 80)
  const cleanMessage = sanitizeErrorText(message, 500)
  try {
    const res = await fetchImpl(`${supabaseUrl}/rest/v1/error_log`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify([{ job: cleanJob, message: cleanMessage }]),
      signal: AbortSignal.timeout(5000),
    })
    return res.ok
  } catch {
    return false
  }
}

export async function pruneErrorLog({
  supabaseUrl,
  serviceKey,
  fetchImpl = fetch,
  now = new Date(),
} = {}) {
  if (!supabaseUrl || !serviceKey) return false
  const cutoff = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000).toISOString()
  try {
    const res = await fetchImpl(
      `${supabaseUrl}/rest/v1/error_log?created_at=lt.${encodeURIComponent(cutoff)}`,
      {
        method: 'DELETE',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Prefer: 'return=minimal',
        },
        signal: AbortSignal.timeout(5000),
      }
    )
    return res.ok
  } catch {
    return false
  }
}
