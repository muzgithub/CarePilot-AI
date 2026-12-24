const store = new Map()

export function cacheGet(key) {
  const hit = store.get(key)
  if (!hit) return null
  if (hit.expires <= Date.now()) {
    store.delete(key)
    return null
  }
  return hit.value
}

export function cacheSet(key, value, ttlMs) {
  store.set(key, { value, expires: Date.now() + ttlMs })
  if (store.size > 500) {
    const now = Date.now()
    for (const [entryKey, entry] of store) {
      if (entry.expires <= now) store.delete(entryKey)
    }
  }
  return value
}

export function cacheDelete(prefix) {
  for (const key of store.keys()) {
    if (key === prefix || key.startsWith(prefix)) store.delete(key)
  }
}
