import { decodeEventLog, getAddress, hexToBigInt, hexToNumber, pad, toEventSelector, type Address, type Hex } from 'viem'
import { vaultFlowAbi } from '@/vaultflow/abi'
import type { EngineConfig } from './engine'
import type { Activity, LogFilter, RawLog } from './types'

const DEPOSITED = toEventSelector('event Deposited(address indexed user, uint256 amount, uint256 newBalance)')
const WITHDRAWN = toEventSelector('event Withdrawn(address indexed user, address indexed to, uint256 amount)')
const VAULT_TRANSFER = toEventSelector('event VaultTransfer(address indexed from, address indexed to, uint256 amount, string memo)')

export function vaultFilters(user: Address, vault: Address): LogFilter[] {
  const me = pad(user, { size: 32 })
  return [
    { address: vault, topics: [[DEPOSITED, WITHDRAWN, VAULT_TRANSFER], me] },
    { address: vault, topics: [VAULT_TRANSFER, null, me] },
  ]
}

export function decodeVaultLogs(raw: RawLog[], user: Address, vault: Address, usdcDecimals: number): Activity[] {
  const me = user.toLowerCase()
  const out = new Map<string, Activity>()
  for (const log of raw) {
    if (log.address.toLowerCase() !== vault.toLowerCase()) continue
    try {
      const decoded = decodeEventLog({ abi: vaultFlowAbi, topics: log.topics as [Hex, ...Hex[]], data: log.data })
      const logIndex = hexToNumber(log.logIndex)
      const base = {
        id: `${log.transactionHash}:${logIndex}`,
        decimals: usdcDecimals,
        hash: log.transactionHash,
        blockNumber: hexToBigInt(log.blockNumber),
        logIndex,
        timestamp: log.blockTimestamp ? hexToNumber(log.blockTimestamp) : undefined,
        status: 'success' as const,
      }
      if (decoded.eventName === 'Deposited') {
        out.set(base.id, { ...base, kind: 'deposit', amount: decoded.args.amount })
      } else if (decoded.eventName === 'Withdrawn') {
        out.set(base.id, { ...base, kind: 'withdraw', amount: decoded.args.amount, counterparty: getAddress(decoded.args.to) })
      } else if (decoded.eventName === 'VaultTransfer') {
        const outgoing = decoded.args.from.toLowerCase() === me
        out.set(base.id, {
          ...base,
          kind: outgoing ? 'vault-send' : 'vault-receive',
          amount: decoded.args.amount,
          counterparty: getAddress(outgoing ? decoded.args.to : decoded.args.from),
          memo: decoded.args.memo || undefined,
        })
      }
    } catch {
      // Not a VaultFlow event; skip.
    }
  }
  return [...out.values()]
}

export function vaultEngineConfig(p: { user: Address; vault: Address; chainId: number; usdcDecimals: number; deployBlock?: bigint }): EngineConfig<Activity> {
  return {
    cacheKey: `vault:${p.chainId}:${p.vault.toLowerCase()}:${p.user.toLowerCase()}`,
    filters: vaultFilters(p.user, p.vault),
    decode: (logs) => decodeVaultLogs(logs, p.user, p.vault, p.usdcDecimals),
    // Never search before the contract existed.
    floor: p.deployBlock,
    initialChunks: 12,
    olderChunks: 12,
    target: 25,
  }
}
