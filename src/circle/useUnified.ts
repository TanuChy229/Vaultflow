import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { isAddress } from 'viem'
import { useAccount } from 'wagmi'
import { createWalletAdapter } from './adapter'
import { circleChains, type CircleChainId } from './chains'

export interface UnifiedBalances {
  total: string
  chains: { chain: string; amount: string }[]
}

export type UnifiedOp = { phase: 'idle' | 'working' | 'done' | 'failed'; label?: string; txHash?: string; explorerUrl?: string; error?: string }

async function loadKit() {
  const { AppKit } = await import('@circle-fin/app-kit')
  return new AppKit()
}

const msg = (e: unknown) => (e instanceof Error ? e.message.split('\n')[0] : 'Something went wrong')

/** Circle Gateway unified USDC balance through App Kit. Reads are free; deposit and spend need a button press. */
export function useUnified(isMainnet: boolean) {
  const { address, connector } = useAccount()
  const queryClient = useQueryClient()
  const chains = circleChains(isMainnet)
  const networkType = isMainnet ? 'mainnet' : 'testnet'
  const [op, setOp] = useState<UnifiedOp>({ phase: 'idle' })

  const balances = useQuery({
    queryKey: ['gateway-balances', address, networkType],
    enabled: Boolean(address),
    retry: 1,
    refetchInterval: 30_000,
    queryFn: async (): Promise<UnifiedBalances> => {
      const kit = await loadKit()
      const res = await kit.unifiedBalance.getBalances({ sources: { address: address as string }, networkType })
      return {
        total: res.totalConfirmedBalance,
        chains: res.breakdown.flatMap((a) => a.breakdown.map((c) => ({ chain: String(c.chain), amount: c.confirmedBalance }))).filter((c) => Number(c.amount) > 0),
      }
    },
  })

  const finish = (label: string, r: { txHash?: string; explorerUrl?: string }) => {
    setOp({ phase: 'done', label, txHash: r.txHash, explorerUrl: r.explorerUrl })
    void queryClient.invalidateQueries({ queryKey: ['gateway-balances'] })
  }

  const deposit = useCallback(
    async (chainId: string, amount: string) => {
      const chain = chains.find((c) => c.id === chainId)
      if (!connector || !chain) return
      setOp({ phase: 'working', label: 'Depositing to your unified balance' })
      try {
        const [kit, adapter] = await Promise.all([loadKit(), createWalletAdapter(connector, chain.chain)])
        const r = await kit.unifiedBalance.deposit({ from: { adapter, chain: chain.id as CircleChainId }, amount })
        finish('Deposit complete', r)
      } catch (e) {
        setOp({ phase: 'failed', error: msg(e) })
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [connector, chains],
  )

  const spend = useCallback(
    async (chainId: string, amount: string, recipient: string) => {
      const target = recipient || address
      if (!connector || !target || !isAddress(target)) return
      setOp({ phase: 'working', label: 'Spending from your unified balance' })
      try {
        const [kit, adapter] = await Promise.all([loadKit(), createWalletAdapter(connector)])
        const r = await kit.unifiedBalance.spend({
          from: { adapter },
          to: { chain: chainId as CircleChainId, recipientAddress: target, useForwarder: true },
          token: 'USDC',
          amountIn: amount,
        } as never)
        finish('Spend complete', r)
      } catch (e) {
        setOp({ phase: 'failed', error: msg(e) })
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [connector, address],
  )

  return { address, chains, balances, op, deposit, spend, resetOp: () => setOp({ phase: 'idle' }) }
}
