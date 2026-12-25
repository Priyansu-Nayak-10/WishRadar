/**
 * Bounded in-memory TTL map for serverless API caches.
 * Evicts expired entries first, then oldest (LRU) when maxEntries is reached.
 */
export function createBoundedTtlMap({ maxEntries = 500, getTtlMs } = {}) {
  const map = new Map()

  function isExpired(entry, now) {
    const ttl = typeof getTtlMs === 'function' ? getTtlMs(entry) : 0
    if (!ttl || ttl <= 0) return false
    return now - entry.time >= ttl
  }

  function pruneExpired(now) {
    for (const [k, v] of map) {
      if (isExpired(v, now)) {
        map.delete(k)
      }
    }
  }

  return {
    get(key, now = Date.now()) {
      const entry = map.get(key)
      if (!entry) return undefined
      if (isExpired(entry, now)) {
        map.delete(key)
        return undefined
      }
      // Refresh insertion order for LRU eviction
      map.delete(key)
      map.set(key, entry)
      return entry
    },
    set(key, entry, now = Date.now()) {
      if (map.has(key)) {
        map.delete(key)
      } else if (map.size >= maxEntries) {
        pruneExpired(now)
        while (map.size >= maxEntries) {
          const oldestKey = map.keys().next().value
          if (oldestKey === undefined) break
          map.delete(oldestKey)
        }
      }
      map.set(key, entry)
    },
    get size() {
      return map.size
    },
  }
}

/**
 * Bounded per-IP rate-limiter Map for serverless API routes.
 */
export function createIpRateLimiter({
  windowMs = 5 * 60 * 1000,
  maxRequests = 30,
  maxEntries = 1000,
  inclusiveReset = false,
} = {}) {
  const ipRateLimits = new Map()

  function pruneExpired(now) {
    for (const [ip, entry] of ipRateLimits) {
      const expired = inclusiveReset
        ? now - entry.start >= windowMs
        : now - entry.start > windowMs
      if (expired) {
        ipRateLimits.delete(ip)
      }
    }
  }

  return {
    isRateLimited(ip, now = Date.now()) {
      const entry = ipRateLimits.get(ip)
      const expired =
        !entry ||
        (inclusiveReset ? now - entry.start >= windowMs : now - entry.start > windowMs)

      if (expired) {
        if (entry) {
          ipRateLimits.delete(ip)
        } else if (ipRateLimits.size >= maxEntries) {
          pruneExpired(now)
          while (ipRateLimits.size >= maxEntries) {
            const oldestIp = ipRateLimits.keys().next().value
            if (oldestIp === undefined) break
            ipRateLimits.delete(oldestIp)
          }
        }
        ipRateLimits.set(ip, { start: now, count: 1 })
        return false
      }

      entry.count += 1
      return entry.count > maxRequests
    },
    get size() {
      return ipRateLimits.size
    },
  }
}
