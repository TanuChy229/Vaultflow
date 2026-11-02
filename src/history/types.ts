import type { Address, Hash, Hex } from 'viem'

export interface RawLog {
  address: Address
  topics: Hex[]
  data: Hex
  blockNumber: Hex
  logIndex: Hex
  transactionHash: Hash
  blockTimestamp?: Hex
}

export interface LogFilter {
  address: Address
  topics: (Hex | Hex[] | null)[]
}

export interface RawReceipt {
  status: 'success' | 'reverted'
  logs: RawLog[]
}

/** Everything the history engine needs from a chain. Implemented with viem in the app and in scripts. */
export interface ChainReader {
  getBlockNumber(): Promise<bigint>
  getLogs(filter: LogFilter, fromBlock: bigint, toBlock: bigint): Promise<RawLog[]>
  getReceipt(hash: Hash): Promise<RawReceipt | null>
  getBlockTimestamp(blockNumber: bigint): Promise<number>
  readDecimals(token: Address): Promise<number>
}

export type ActivityKind = 'send' | 'receive' | 'deposit' | 'withdraw' | 'vault-send' | 'vault-receive'

export interface Activity {
  id: string
  kind: ActivityKind
  /** Raw amount in `decimals` units. */
  amount: bigint
  /** 6 for the ERC-20 view, 18 for the native view. Never mixed. */
  decimals: number
  /** Which USDC interface moved the funds, once known. Both are the same asset on Arc. */
  rail?: 'erc20' | 'native'
  counterparty?: Address
  memo?: string
  hash: Hash
  blockNumber: bigint
  logIndex: number
  timestamp?: number
  /** Only successful transactions emit these logs, so every indexed entry is a success. */
  status: 'success'
}
