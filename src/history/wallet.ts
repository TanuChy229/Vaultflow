import { decodeEventLog, erc20Abi, getAddress, hexToBigInt, hexToNumber, pad, toEventSelector, type Address, type Hex } from 'viem'
import { Amount, gasTokenDecimalsFor, usdcDecimalsFor, usdcToGasToken } from '@/onchain-money'
import type { EngineConfig } from './engine'
import { Scheduler, withRetry } from './rpc'
import type { Activity, ChainReader, LogFilter, RawLog } from './types'

/** Arc's EIP-7708 system emitter: logs every USDC movement (native sends and ERC-20 transfers) at 18 decimals. */
export const SYSTEM_EMITTER: Address = '0xffffFFFfFFffffffffffffffFfFFFfffFFFfFFfE'
export const TRANSFER_TOPIC: Hex = toEventSelector('event Transfer(address indexed from, address indexed to, uint256 value)')

export interface WalletHistoryParams {
  user: Address
  chainId: number
  /** Verified USDC ERC-20 contract for this chain, from @/onchain-facts. */
  usdc: Address
  /** Transfers to or from the vault are shown as vault deposits and withdrawals instead. */
  vault?: Address
  reader: ChainReader
  sched: Scheduler
}

/**
 * Wallet transfers are read from the system emitter, as Arc's wallet guide specifies: one stream that covers
 * plain native sends AND ERC-20 transfers, so nothing is counted twice. Two queries, because a topic
 * position cannot match "from me OR to me": one with the wallet as sender, one as recipient.
 */
export function walletFilters(user: Address): LogFilter[] {
  const me = pad(user, { size: 32 })
  return [
    { address: SYSTEM_EMITTER, topics: [TRANSFER_TOPIC, me] },
    { address: SYSTEM_EMITTER, topics: [TRANSFER_TOPIC, null, me] },
  ]
}

export function decodeWalletLogs(raw: RawLog[], p: Pick<WalletHistoryParams, 'user' | 'vault'>): Activity[] {
  const me = p.user.toLowerCase()
  const vault = p.vault?.toLowerCase()
  const out = new Map<string, Activity>()
  for (const log of raw) {
    if (log.address.toLowerCase() !== SYSTEM_EMITTER.toLowerCase()) continue
    try {
      const { args } = decodeEventLog({ abi: erc20Abi, eventName: 'Transfer', topics: log.topics as [Hex, ...Hex[]], data: log.data })
      const from = args.from.toLowerCase()
      const to = args.to.toLowerCase()
      if (from !== me && to !== me) continue
      if (from === vault || to === vault) continue
      if (args.value === 0n) continue
      const outgoing = from === me
      const logIndex = hexToNumber(log.logIndex)
      const id = `${log.transactionHash}:${logIndex}`
      out.set(id, {
        id,
        kind: outgoing ? 'send' : 'receive',
        amount: args.value,
        decimals: 18,
        counterparty: getAddress(outgoing ? args.to : args.from),
        hash: log.transactionHash,
        blockNumber: hexToBigInt(log.blockNumber),
        logIndex,
        timestamp: log.blockTimestamp ? hexToNumber(log.blockTimestamp) : undefined,
        status: 'success',
      })
    } catch {
      // A log this app does not understand is skipped, never shown as a guess.
    }
  }
  return [...out.values()]
}

/**
 * For each transfer, fetches its receipt and looks for the ERC-20 Transfer log from the verified USDC
 * contract with the same sender and recipient. If it exists, the transfer went through the ERC-20 interface and
 * its 6-decimal value must equal the system log's 18-decimal value; if it does not, it was a native send.
 * A failed lookup leaves the rail unknown and is retried on a later refresh. It never invents a value.
 */
export async function enrichWallet(items: Activity[], p: WalletHistoryParams): Promise<Activity[]> {
  const out: Activity[] = []
  for (const item of items) {
    let next = item
    try {
      const receipt = await withRetry(p.sched, () => p.reader.getReceipt(item.hash))
      if (receipt) {
        const me = p.user.toLowerCase()
        const erc20 = receipt.logs.find((l) => {
          if (l.address.toLowerCase() !== p.usdc.toLowerCase() || l.topics[0] !== TRANSFER_TOPIC || l.topics.length < 3) return false
          const from = `0x${l.topics[1].slice(26)}`.toLowerCase()
          const to = `0x${l.topics[2].slice(26)}`.toLowerCase()
          return item.kind === 'send' ? from === me && to === item.counterparty?.toLowerCase() : to === me && from === item.counterparty?.toLowerCase()
        })
        if (erc20) {
          const value6 = hexToBigInt(erc20.data)
          const expected18 = usdcToGasToken(p.chainId, Amount.fromRaw(value6, usdcDecimalsFor(p.chainId))).raw
          // Only trust the ERC-20 log if it agrees with the system log; otherwise keep the 18-decimal figure.
          if (expected18 === item.amount) next = { ...item, rail: 'erc20', amount: value6, decimals: usdcDecimalsFor(p.chainId) }
          else next = { ...item, rail: 'native' }
        } else {
          next = { ...item, rail: 'native', decimals: gasTokenDecimalsFor(p.chainId) }
        }
      }
      if (next.timestamp === undefined) {
        const ts = await withRetry(p.sched, () => p.reader.getBlockTimestamp(item.blockNumber))
        next = { ...next, timestamp: ts }
      }
    } catch {
      // Leave this item un-enriched; it still displays with the 18-decimal system-log amount.
    }
    out.push(next)
  }
  return out
}

export function walletEngineConfig(p: WalletHistoryParams): EngineConfig<Activity> {
  return {
    cacheKey: `wallet:${p.chainId}:${p.user.toLowerCase()}:${p.vault?.toLowerCase() ?? 'novault'}`,
    filters: walletFilters(p.user),
    decode: (logs) => decodeWalletLogs(logs, p),
    enrich: (items) => enrichWallet(items, p),
    // About 17 hours of blocks per automatic pass at ~0.5 s per block; "Load older" extends it.
    initialChunks: 12,
    olderChunks: 12,
    target: 25,
  }
}

/**
 * Confirms the USDC contract really uses the decimals the app assumes before any amount is formatted.
 * Returns an error message when it does not.
 */
export async function verifyUsdcDecimals(reader: ChainReader, sched: Scheduler, usdc: Address, expected: number): Promise<string | undefined> {
  try {
    const actual = await withRetry(sched, () => reader.readDecimals(usdc))
    return actual === expected ? undefined : `USDC at ${usdc} reports ${actual} decimals, not ${expected}. Amounts are hidden.`
  } catch {
    return 'Could not verify the USDC token decimals. Amounts are hidden until they can be checked.'
  }
}
