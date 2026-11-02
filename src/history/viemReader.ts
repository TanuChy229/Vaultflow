import { erc20Abi, type Address, type Hash, type PublicClient } from 'viem'
import type { ChainReader, LogFilter, RawLog, RawReceipt } from './types'

/** Adapts a viem public client to the minimal reader the history engine uses. */
export function viemReader(client: PublicClient): ChainReader {
  return {
    getBlockNumber: () => client.getBlockNumber(),
    async getLogs(filter: LogFilter, fromBlock: bigint, toBlock: bigint) {
      const result: unknown = await client.request({
        method: 'eth_getLogs',
        params: [{ ...filter, fromBlock: `0x${fromBlock.toString(16)}`, toBlock: `0x${toBlock.toString(16)}` }],
      } as never)
      return result as RawLog[]
    },
    async getReceipt(hash: Hash): Promise<RawReceipt | null> {
      try {
        const receipt = await client.getTransactionReceipt({ hash })
        return {
          status: receipt.status,
          logs: receipt.logs.map((l) => ({
            address: l.address,
            topics: [...l.topics],
            data: l.data,
            blockNumber: `0x${l.blockNumber.toString(16)}`,
            logIndex: `0x${l.logIndex.toString(16)}`,
            transactionHash: l.transactionHash,
          })),
        }
      } catch (error) {
        if (error instanceof Error && error.name === 'TransactionReceiptNotFoundError') return null
        throw error
      }
    },
    async getBlockTimestamp(blockNumber: bigint) {
      const block = await client.getBlock({ blockNumber })
      return Number(block.timestamp)
    },
    readDecimals: (token: Address) => client.readContract({ address: token, abi: erc20Abi, functionName: 'decimals' }),
  }
}
