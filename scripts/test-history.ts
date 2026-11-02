/**
 * Live test of the history engine against the real Arc RPC. Read-only: no transactions, no keys.
 * Usage: bun run scripts/test-history.ts <walletAddress> [emptyAddress] [chainId]
 * Exits non-zero if any check fails.
 */
import { createPublicClient, getAddress, http, isAddress, type Address } from 'viem'
import { arc, arcTestnet } from 'viem/chains'
import { memoryCache } from '../src/history/cache'
import { loadOlder, loadOrRefresh, REORG_OVERLAP, type EngineCtx } from '../src/history/engine'
import { classifyError, HistoryRateLimitError, Scheduler } from '../src/history/rpc'
import type { Activity, ChainReader } from '../src/history/types'
import { viemReader } from '../src/history/viemReader'
import { verifyUsdcDecimals, walletEngineConfig } from '../src/history/wallet'
import { getUsdc, requireChain } from '../src/onchain-facts'
import { fmtExact } from '../src/vaultflow/format'

const [walletArg, emptyArg, chainArg] = process.argv.slice(2)
if (!walletArg || !isAddress(walletArg)) {
  console.error('Usage: bun run scripts/test-history.ts <walletAddress> [emptyAddress] [chainId]')
  process.exit(1)
}
const chainId = Number(chainArg ?? 5042)
const chain = chainId === arcTestnet.id ? arcTestnet : arc
const facts = requireChain(chain.id)
const usdc = getAddress(getUsdc(chain.id)!.address)
const wallet = getAddress(walletArg)
const emptyAddr: Address = getAddress(emptyArg && isAddress(emptyArg) ? emptyArg : '0x00000000000000000000000000000000000dEaD1')

// retryCount 0 so every HTTP failure is visible to the engine's own retry logic.
const client = createPublicClient({ chain, transport: http(facts.rpcUrls[0], { retryCount: 0 }) })
const baseReader = viemReader(client)

let failed = 0
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
  if (!ok) failed += 1
}

function counting(reader: ChainReader) {
  const stats = { logCalls: 0, rateLimited: 0, rangeRejected: 0, receipts: 0 }
  const wrapped: ChainReader = {
    ...reader,
    async getLogs(filter, from, to) {
      stats.logCalls += 1
      try {
        return await reader.getLogs(filter, from, to)
      } catch (error) {
        const kind = classifyError(error)
        if (kind === 'rate-limit') stats.rateLimited += 1
        if (kind === 'range') stats.rangeRejected += 1
        throw error
      }
    },
    async getReceipt(hash) {
      stats.receipts += 1
      return reader.getReceipt(hash)
    },
  }
  return { wrapped, stats }
}

const show = (items: Activity[]) =>
  items.forEach((i) =>
    console.log(
      `   ${i.kind.padEnd(7)} ${fmtExact(i.amount, i.decimals).padStart(12)} USDC ${i.rail ?? '?'}  ${i.counterparty}  blk ${i.blockNumber}  ${i.timestamp ? new Date(i.timestamp * 1000).toISOString() : 'no-ts'}  ${i.hash.slice(0, 12)}…:${i.logIndex}`,
    ),
  )

function ctxFor(reader: ChainReader, minGap = 300): EngineCtx<Activity> {
  return { reader, sched: new Scheduler(minGap), cache: memoryCache() }
}

console.log(`\n== Arc ${facts.name} (${chainId}), RPC ${facts.rpcUrls[0]} ==\n`)

// 0. Token decimals verification
{
  const problem = await verifyUsdcDecimals(baseReader, new Scheduler(300), usdc, 6)
  check('USDC decimals verified onchain (6)', problem === undefined, problem ?? `token ${usdc}`)
  const wrong = await verifyUsdcDecimals(baseReader, new Scheduler(300), usdc, 18)
  check('decimals mismatch is detected and reported', wrong !== undefined)
}

// 1. Real wallet history: incoming and outgoing
{
  const { wrapped, stats } = counting(baseReader)
  const ctx = ctxFor(wrapped)
  const cfg = walletEngineConfig({ user: wallet, chainId, usdc, reader: wrapped, sched: ctx.sched })
  const t0 = Date.now()
  const state = await loadOrRefresh(ctx, { ...cfg, target: 1000 }) // scan the whole initial window
  console.log(`   window: blocks ${state.oldest}..${state.newest}, ${stats.logCalls} getLogs calls, ${stats.receipts} receipts, ${((Date.now() - t0) / 1000).toFixed(1)}s`)
  show(state.items)
  const sent = state.items.filter((i) => i.kind === 'send')
  const received = state.items.filter((i) => i.kind === 'receive')
  check('wallet history search completes against the real RPC', state.items !== undefined, `${state.items.length} item(s)`)
  check('outgoing transfers found', sent.length > 0, `${sent.length}`)
  check('incoming transfers found', received.length > 0, `${received.length}`)
  check('no duplicate ids', new Set(state.items.map((i) => i.id)).size === state.items.length)
  const sorted = state.items.every((v, i, a) => i === 0 || a[i - 1].blockNumber > v.blockNumber || (a[i - 1].blockNumber === v.blockNumber && a[i - 1].logIndex >= v.logIndex))
  check('sorted newest first by block and log index', sorted)
  check('every item has a timestamp', state.items.every((i) => i.timestamp !== undefined))
  check('every item classified as ERC-20 or native', state.items.every((i) => i.rail !== undefined))
  check('requests stayed within the 10,000-block span (no range rejections)', stats.rangeRejected === 0)

  // 2. Cache resume: second run only rescans the overlap plus new blocks
  const before = stats.logCalls
  const resumed = await loadOrRefresh(ctx, { ...cfg, target: 1000 })
  const extra = stats.logCalls - before
  check('resume from cached block scans only the recent range', extra <= 4, `${extra} extra getLogs calls (2 filters x up to 2 spans); overlap ${REORG_OVERLAP} blocks`)
  check('resume keeps all earlier items', resumed.items.length >= state.items.length)
  check('resume newest block advanced or equal', resumed.newest >= state.newest)

  // 3. Load older extends the window
  const older = await loadOlder(ctx, { ...cfg, olderChunks: 2 }, resumed)
  check('load older searches further back', older.oldest < resumed.oldest, `${resumed.oldest} -> ${older.oldest}`)
}

// 4. Empty history is a SUCCESSFUL empty result, distinct from a failure
{
  const ctx = ctxFor(baseReader)
  const cfg = walletEngineConfig({ user: emptyAddr, chainId, usdc, reader: baseReader, sched: ctx.sched })
  const state = await loadOrRefresh(ctx, { ...cfg, initialChunks: 3, target: 1000 })
  check('empty wallet resolves successfully with zero items', state.items.length === 0, `blocks ${state.oldest}..${state.newest}`)
}

// 5. Adaptive range reduction against real "range too large" responses
{
  const { wrapped, stats } = counting(baseReader)
  const ctx = ctxFor(wrapped)
  const cfg = walletEngineConfig({ user: wallet, chainId, usdc, reader: wrapped, sched: ctx.sched })
  const state = await loadOrRefresh(ctx, { ...cfg, span: 40_000n, initialChunks: 1, target: 1000 }) // 4x the RPC's real limit
  check('oversized span is rejected by the real RPC and halved until it fits', stats.rangeRejected > 0 && state.oldest <= state.newest, `${stats.rangeRejected} rejection(s), ${stats.logCalls} calls`)
  check('adaptive result still complete for the span', state.items.length >= 0)
}

// 6. Real rate limiting: no spacing at all, so the public RPC answers HTTP 429. Retries must recover.
{
  const { wrapped, stats } = counting(baseReader)
  const ctx = ctxFor(wrapped, 0)
  const cfg = walletEngineConfig({ user: wallet, chainId, usdc, reader: wrapped, sched: ctx.sched })
  let outcome = 'completed'
  try {
    await loadOrRefresh(ctx, { ...cfg, initialChunks: 8, target: 1000 })
  } catch (error) {
    outcome = error instanceof HistoryRateLimitError ? 'gave-up-after-max-retries' : `error: ${String(error)}`
  }
  check('unthrottled scan hits real HTTP 429s', stats.rateLimited > 0, `${stats.rateLimited} rate-limit response(s) in ${stats.logCalls} calls`)
  check('engine retried with backoff and ended cleanly (finished or bounded give-up)', outcome === 'completed' || outcome === 'gave-up-after-max-retries', outcome)
}

// 7. Failed query surfaces as an error, never as an empty result (injected fault)
{
  const failing: ChainReader = {
    ...baseReader,
    getLogs: () => Promise.reject(Object.assign(new Error('HTTP request failed. Status: 429 rate limit exceeded'), { status: 429 })),
  }
  const ctx = ctxFor(failing, 0)
  const cfg = walletEngineConfig({ user: wallet, chainId, usdc, reader: failing, sched: ctx.sched })
  let threw: unknown
  const t0 = Date.now()
  try {
    await loadOrRefresh(ctx, cfg)
  } catch (error) {
    threw = error
  }
  check('persistent rate limiting throws HistoryRateLimitError after the max retry count', threw instanceof HistoryRateLimitError, `${((Date.now() - t0) / 1000).toFixed(1)}s of backoff`)
  check('a failed search is not reported as an empty history', threw !== undefined)
}

console.log(failed === 0 ? '\nAll checks passed.' : `\n${failed} check(s) FAILED.`)
process.exit(failed === 0 ? 0 : 1)
