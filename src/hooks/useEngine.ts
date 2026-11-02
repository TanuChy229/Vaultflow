import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { browserCache } from '@/history/cache'
import { loadOlder, loadOrRefresh, type EngineConfig, type EngineState, type HistoryItem } from '@/history/engine'
import { HistoryRateLimitError } from '@/history/rpc'
import { historyScheduler } from '@/history/shared'
import type { ChainReader } from '@/history/types'

const cache = browserCache()

const POLL_MS = 20_000
const MAX_BACKOFF_MS = 120_000
/** After this many failed refreshes in a row, stop retrying automatically until the user presses Refresh. */
const MAX_AUTO_FAILURES = 4

export type HistoryPhase = 'idle' | 'loading' | 'ready' | 'error'

export interface HistoryView<T> {
  items: T[]
  /** `ready` only after a search finished successfully, so an empty list can honestly say "No transactions found". */
  phase: HistoryPhase
  error?: string
  searchedFrom?: bigint
  head?: bigint
  reachedStart: boolean
  /** A request is in flight. New requests are ignored until it finishes. */
  busy: boolean
  refresh: () => void
  loadOlder: () => void
}

/** A check that must pass before scanning, such as verifying the token's decimals. */
export class PreflightError extends Error {}

function describe(error: unknown): string {
  if (error instanceof PreflightError) return error.message
  if (error instanceof HistoryRateLimitError) return 'The Arc RPC is rate limiting requests. Try again in a moment.'
  return 'History could not be loaded from the network. Try again in a moment.'
}

interface ViewState<T> {
  key?: string
  data?: EngineState<T>
  phase: HistoryPhase
  error?: string
}

export function useEngine<T extends HistoryItem>(cfg: EngineConfig<T> | undefined, reader: ChainReader | undefined, preflight?: () => Promise<string | undefined>): HistoryView<T> {
  const key = cfg?.cacheKey
  const enabled = Boolean(cfg && reader)
  const [state, setState] = useState<ViewState<T>>({ phase: 'idle' })
  const [busyKey, setBusyKey] = useState<string>()
  const inFlight = useRef(false)
  const failures = useRef(0)
  const generation = useRef(0)
  const latest = useRef({ cfg, reader, preflight })
  useEffect(() => {
    latest.current = { cfg, reader, preflight }
  })

  const run = useCallback(async (mode: 'refresh' | 'older') => {
    const { cfg: c, reader: r, preflight: pre } = latest.current
    if (!c || !r || inFlight.current) return // single flight: never overlap requests
    inFlight.current = true
    setBusyKey(c.cacheKey)
    const gen = generation.current
    const stale = () => generation.current !== gen
    const ctx = {
      reader: r,
      sched: historyScheduler,
      cache,
      shouldStop: stale,
      onProgress: (data: EngineState<T>) => {
        if (!stale()) setState((prev) => ({ ...prev, key: c.cacheKey, data }))
      },
    }
    try {
      const problem = await pre?.()
      if (problem) throw new PreflightError(problem)
      const base = cache.load<EngineState<T>>(c.cacheKey)
      const next = mode === 'older' && base ? await loadOlder(ctx, c, base) : await loadOrRefresh(ctx, c)
      if (stale()) return
      failures.current = 0
      setState({ key: c.cacheKey, data: next, phase: 'ready' })
    } catch (error) {
      if (stale() || (error instanceof DOMException && error.name === 'AbortError')) return
      failures.current += 1
      setState((prev) => ({ ...prev, key: c.cacheKey, phase: 'error', error: describe(error) }))
    } finally {
      if (!stale()) {
        inFlight.current = false
        setBusyKey(undefined)
      }
    }
  }, [])

  // A new account, chain, or contract invalidates any request in flight and starts fresh.
  useEffect(() => {
    generation.current += 1
    inFlight.current = false
    failures.current = 0
    if (!key || !enabled) return
    // Balances load first; history starts a moment later.
    const start = setTimeout(() => void run('refresh'), 1_200)
    return () => clearTimeout(start)
  }, [key, enabled, run])

  // Poll with exponential backoff, and stop auto-retrying after repeated failures.
  useEffect(() => {
    if (!key || !enabled) return
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      if (failures.current < MAX_AUTO_FAILURES && !inFlight.current) void run('refresh')
      timer = setTimeout(tick, Math.min(POLL_MS * 2 ** failures.current, MAX_BACKOFF_MS))
    }
    timer = setTimeout(tick, POLL_MS)
    return () => clearTimeout(timer)
  }, [key, enabled, run])

  const refresh = useCallback(() => {
    failures.current = 0
    void run('refresh')
  }, [run])
  const older = useCallback(() => void run('older'), [run])

  const cached = useMemo(() => (key ? cache.load<EngineState<T>>(key) : undefined), [key])
  const mine = state.key === key
  const data = mine && state.data ? state.data : cached
  const phase: HistoryPhase = mine && state.phase !== 'idle' ? state.phase : cached ? 'loading' : 'idle'
  return {
    items: data?.items ?? [],
    phase,
    error: mine ? state.error : undefined,
    searchedFrom: data?.oldest,
    head: data?.newest,
    reachedStart: data?.reachedFloor ?? false,
    busy: busyKey === key,
    refresh,
    loadOlder: older,
  }
}
