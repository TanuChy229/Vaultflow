/** Persists the last successfully scanned block range and the items found, per chain and address. */
export interface HistoryCache {
  load<T>(key: string): T | undefined
  save<T>(key: string, value: T): void
  clear(key: string): void
}

const BIG = '__bigint__'
const replacer = (_key: string, value: unknown) => (typeof value === 'bigint' ? { [BIG]: value.toString() } : value)
const reviver = (_key: string, value: unknown) => {
  if (value && typeof value === 'object' && BIG in value) return BigInt((value as Record<string, string>)[BIG])
  return value
}

const PREFIX = 'vaultflow:history:v1:'

export function browserCache(): HistoryCache {
  return {
    load<T>(key: string): T | undefined {
      try {
        const raw = window.localStorage.getItem(PREFIX + key)
        return raw ? (JSON.parse(raw, reviver) as T) : undefined
      } catch {
        return undefined
      }
    },
    save(key, value) {
      try {
        window.localStorage.setItem(PREFIX + key, JSON.stringify(value, replacer))
      } catch {
        // Storage can be full or blocked; history still works without the cache.
      }
    },
    clear(key) {
      try {
        window.localStorage.removeItem(PREFIX + key)
      } catch {
        // Nothing to clear.
      }
    },
  }
}

export function memoryCache(): HistoryCache {
  const store = new Map<string, string>()
  return {
    load<T>(key: string): T | undefined {
      const raw = store.get(key)
      return raw ? (JSON.parse(raw, reviver) as T) : undefined
    },
    save(key, value) {
      store.set(key, JSON.stringify(value, replacer))
    },
    clear(key) {
      store.delete(key)
    },
  }
}
