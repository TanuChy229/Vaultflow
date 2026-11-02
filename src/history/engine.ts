import type { HistoryCache } from './cache'
import { DEFAULT_SPAN, getLogsAdaptive, Scheduler, withRetry } from './rpc'
import type { ChainReader, LogFilter, RawLog } from './types'

export interface HistoryItem {
  id: string
  blockNumber: bigint
  logIndex: number
}

export interface EngineConfig<T extends HistoryItem> {
  cacheKey: string
  filters: LogFilter[]
  decode: (logs: RawLog[]) => T[]
  /** Fills in details (e.g. which USDC interface moved the funds). Must never throw for a single bad item. */
  enrich?: (items: T[]) => Promise<T[]>
  /** Never scan below this block (e.g. the contract deployment block). */
  floor?: bigint
  span?: bigint
  initialChunks: number
  olderChunks: number
  /** Stop the first scan early once this many items are found. */
  target: number
}

export interface EngineState<T> {
  items: T[]
  /** Chain head at the last successful scan. */
  newest: bigint
  /** Oldest block already searched. Everything from here to `newest` has been searched. */
  oldest: bigint
  reachedFloor: boolean
}

export interface EngineCtx<T> {
  reader: ChainReader
  sched: Scheduler
  cache: HistoryCache
  onProgress?: (state: EngineState<T>) => void
  /** Polled between requests so an unmounted view stops scanning instead of finishing in the background. */
  shouldStop?: () => boolean
}

function guard<T>(ctx: EngineCtx<T>) {
  if (ctx.shouldStop?.()) throw new DOMException('Stopped', 'AbortError')
}

/** Blocks re-searched on every refresh, so late or replaced logs near the head are corrected. */
export const REORG_OVERLAP = 32n

const sortItems = <T extends HistoryItem>(items: T[]) =>
  items.sort((a, b) => (a.blockNumber === b.blockNumber ? b.logIndex - a.logIndex : a.blockNumber > b.blockNumber ? -1 : 1))

/** Deduplicates by id (transaction hash + log index), keeping the last occurrence, newest first. */
function mergeItems<T extends HistoryItem>(...lists: T[][]): T[] {
  const byId = new Map<string, T>()
  for (const list of lists) for (const item of list) byId.set(item.id, item)
  return sortItems([...byId.values()])
}

async function scanSpan<T extends HistoryItem>(ctx: EngineCtx<T>, cfg: EngineConfig<T>, from: bigint, to: bigint, known: Map<string, T>): Promise<T[]> {
  const logs: RawLog[] = []
  // One request at a time, never in parallel.
  for (const filter of cfg.filters) {
    guard(ctx)
    logs.push(...(await getLogsAdaptive(ctx.reader, ctx.sched, filter, from, to)))
  }
  const decoded = cfg.decode(logs)
  const reused: T[] = []
  const fresh: T[] = []
  for (const item of decoded) {
    const prior = known.get(item.id)
    if (prior && prior.blockNumber === item.blockNumber) reused.push(prior)
    else fresh.push(item)
  }
  const enriched = cfg.enrich && fresh.length > 0 ? await cfg.enrich(fresh) : fresh
  return [...reused, ...enriched]
}

function persist<T>(ctx: EngineCtx<T>, cfg: { cacheKey: string }, state: EngineState<T>) {
  ctx.cache.save(cfg.cacheKey, state)
  ctx.onProgress?.(state)
}

/** Scans backwards from `fromBlock` (inclusive), at most `chunks` spans, stopping at the floor. */
async function scanBackward<T extends HistoryItem>(
  ctx: EngineCtx<T>,
  cfg: EngineConfig<T>,
  state: EngineState<T>,
  startAt: bigint,
  chunks: number,
  stopAfterNew: number,
): Promise<EngineState<T>> {
  const span = cfg.span ?? DEFAULT_SPAN
  const floor = cfg.floor ?? 0n
  const known = new Map(state.items.map((i) => [i.id, i]))
  let current = state
  let to = startAt
  let found = 0
  for (let i = 0; i < chunks && to >= floor; i++) {
    guard(ctx)
    const from = to - span + 1n > floor ? to - span + 1n : floor
    const items = await scanSpan(ctx, cfg, from, to, known)
    found += items.length
    current = { ...current, items: mergeItems(current.items, items), oldest: from, reachedFloor: from <= floor }
    persist(ctx, cfg, current)
    if (current.reachedFloor || found >= stopAfterNew) break
    to = from - 1n
  }
  if (to < floor) current = { ...current, reachedFloor: true }
  return current
}

async function freshStart<T extends HistoryItem>(ctx: EngineCtx<T>, cfg: EngineConfig<T>, head: bigint): Promise<EngineState<T>> {
  const empty: EngineState<T> = { items: [], newest: head, oldest: head + 1n, reachedFloor: false }
  return scanBackward(ctx, cfg, empty, head, cfg.initialChunks, cfg.target)
}

/** Loads the cached state if there is one and brings it up to the chain head; otherwise scans the newest blocks first. */
export async function loadOrRefresh<T extends HistoryItem>(ctx: EngineCtx<T>, cfg: EngineConfig<T>): Promise<EngineState<T>> {
  const head = await withRetry(ctx.sched, () => ctx.reader.getBlockNumber())
  const cached = ctx.cache.load<EngineState<T>>(cfg.cacheKey)
  if (!cached) return freshStart(ctx, cfg, head)
  ctx.onProgress?.(cached)

  const span = cfg.span ?? DEFAULT_SPAN
  const from = cached.newest > REORG_OVERLAP ? cached.newest - REORG_OVERLAP + 1n : 0n
  if (head <= cached.newest) return cached // no new blocks since the last successful scan
  if (head - from > span * BigInt(cfg.initialChunks)) {
    // Too far behind to catch up cheaply: start over from the newest blocks rather than leave a hole.
    ctx.cache.clear(cfg.cacheKey)
    return freshStart(ctx, cfg, head)
  }

  // Replace the overlap region (reorg safety); reuse enrichment already fetched for the same items.
  const known = new Map(cached.items.map((i) => [i.id, i]))
  const kept = cached.items.filter((i) => i.blockNumber < from)
  let items = kept
  let start = from
  while (start <= head) {
    guard(ctx)
    const end = start + span - 1n < head ? start + span - 1n : head
    items = mergeItems(items, await scanSpan(ctx, cfg, start, end, known))
    start = end + 1n
  }
  const next: EngineState<T> = { ...cached, items, newest: head }
  persist(ctx, cfg, next)
  return next
}

/** Searches further back in time, a bounded number of spans per call. */
export async function loadOlder<T extends HistoryItem>(ctx: EngineCtx<T>, cfg: EngineConfig<T>, state: EngineState<T>): Promise<EngineState<T>> {
  if (state.reachedFloor) return state
  return scanBackward(ctx, cfg, state, state.oldest - 1n, cfg.olderChunks, cfg.target)
}
