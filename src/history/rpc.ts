import type { ChainReader, LogFilter, RawLog } from './types'

/**
 * Largest block span Arc's RPC accepts for eth_getLogs, measured against https://rpc.mainnet.arc.io:
 * a span of 10,000 blocks succeeds, 10,001 is rejected with "requested range too large" (-32012).
 * The engine starts below it and halves on any such rejection.
 */
export const MAX_LOG_SPAN = 10_000n
export const DEFAULT_SPAN = 9_000n

export type ErrorKind = 'rate-limit' | 'range' | 'network' | 'other'

export function classifyError(error: unknown): ErrorKind {
  const e = error as { message?: string; details?: string; shortMessage?: string; status?: number; code?: number } | undefined
  const text = `${e?.message ?? ''} ${e?.details ?? ''} ${e?.shortMessage ?? ''} ${String(error)}`.toLowerCase()
  if (e?.status === 429 || /rate limit|too many requests|\b429\b/.test(text)) return 'rate-limit'
  if (e?.code === -32012 || /range too large|query returned more than|too many results|block range|exceeds the limit/.test(text)) return 'range'
  if (/failed to fetch|network|timeout|timed out|econn|fetch failed/.test(text)) return 'network'
  return 'other'
}

export class HistoryRateLimitError extends Error {
  constructor() {
    super('The Arc RPC is rate limiting requests.')
    this.name = 'HistoryRateLimitError'
  }
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

/**
 * Serial request queue with a minimum gap between calls. Every history request goes through one
 * scheduler, so requests never overlap and never burst (the public RPC returned HTTP 429 after
 * about six back-to-back calls; a 300 ms gap ran 30 consecutive 10,000-block queries cleanly).
 */
export class Scheduler {
  private tail: Promise<unknown> = Promise.resolve()
  private last = 0
  constructor(
    private readonly minGapMs = 300,
    readonly signal?: AbortSignal,
  ) {}

  run<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.tail.then(async () => {
      const wait = this.last + this.minGapMs - Date.now()
      if (wait > 0) await sleep(wait, this.signal)
      try {
        return await fn()
      } finally {
        this.last = Date.now()
      }
    })
    this.tail = result.catch(() => undefined)
    return result
  }
}

export interface RetryOptions {
  maxRetries: number
  baseMs: number
  maxMs: number
}
export const DEFAULT_RETRY: RetryOptions = { maxRetries: 5, baseMs: 800, maxMs: 15_000 }

/** Exponential backoff with full jitter. Rate limits and network faults retry; range errors do not. */
export async function withRetry<T>(sched: Scheduler, fn: () => Promise<T>, opts: RetryOptions = DEFAULT_RETRY): Promise<T> {
  let attempt = 0
  for (;;) {
    try {
      return await sched.run(fn)
    } catch (error) {
      const kind = classifyError(error)
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      if (kind === 'range' || kind === 'other') throw error
      if (attempt >= opts.maxRetries) {
        if (kind === 'rate-limit' || kind === 'network') throw new HistoryRateLimitError()
        throw error
      }
      const ceiling = Math.min(opts.maxMs, opts.baseMs * 2 ** attempt)
      await sleep(Math.random() * ceiling + opts.baseMs / 2, sched.signal)
      attempt += 1
    }
  }
}

/** eth_getLogs for one filter. A "range too large" rejection halves the span until it fits. */
export async function getLogsAdaptive(
  reader: ChainReader,
  sched: Scheduler,
  filter: LogFilter,
  from: bigint,
  to: bigint,
  depth = 0,
): Promise<RawLog[]> {
  try {
    return await withRetry(sched, () => reader.getLogs(filter, from, to))
  } catch (error) {
    if (classifyError(error) !== 'range' || to <= from || depth >= 14) throw error
    const mid = from + (to - from) / 2n
    const head = await getLogsAdaptive(reader, sched, filter, from, mid, depth + 1)
    const tail = await getLogsAdaptive(reader, sched, filter, mid + 1n, to, depth + 1)
    return [...head, ...tail]
  }
}
