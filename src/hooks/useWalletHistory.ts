import { useMemo } from 'react'
import { useAccount, usePublicClient } from 'wagmi'
import type { PublicClient } from 'viem'
import { historyScheduler } from '@/history/shared'
import type { Activity } from '@/history/types'
import { viemReader } from '@/history/viemReader'
import { verifyUsdcDecimals, walletEngineConfig } from '@/history/wallet'
import { vaultEngineConfig } from '@/history/vault'
import type { VaultNetwork } from '@/vaultflow/network'
import { useEngine, type HistoryView } from './useEngine'

const verified = new Map<string, string | undefined>()

/** Wallet transfers (sent and received USDC). Works with or without a deployed vault. */
export function useWalletHistory(network: VaultNetwork): HistoryView<Activity> {
  const { address, isConnected } = useAccount()
  const client = usePublicClient({ chainId: network.chainId }) as PublicClient | undefined
  const reader = useMemo(() => (client ? viemReader(client) : undefined), [client])
  const { chainId, usdc, vault, usdcDecimals } = network

  const cfg = useMemo(() => {
    if (!address || !isConnected || !reader) return undefined
    return walletEngineConfig({ user: address, chainId, usdc, vault, reader, sched: historyScheduler })
  }, [address, isConnected, reader, chainId, usdc, vault])

  // Amounts are only formatted after the token's decimals are confirmed onchain.
  const preflight = useMemo(() => {
    if (!reader) return undefined
    return async () => {
      const key = `${chainId}:${usdc}`
      if (!verified.has(key)) {
        const problem = await verifyUsdcDecimals(reader, historyScheduler, usdc, usdcDecimals)
        if (problem) return problem // not cached, so it is retried
        verified.set(key, undefined)
      }
      return undefined
    }
  }, [reader, chainId, usdc, usdcDecimals])

  return useEngine(cfg, reader, preflight)
}

/** VaultFlow deposits, withdrawals and in-vault transfers. Idle until a vault is deployed. */
export function useVaultHistory(network: VaultNetwork): HistoryView<Activity> {
  const { address, isConnected } = useAccount()
  const client = usePublicClient({ chainId: network.chainId }) as PublicClient | undefined
  const reader = useMemo(() => (client ? viemReader(client) : undefined), [client])
  const { chainId, vault, usdcDecimals, deployBlock } = network

  const cfg = useMemo(() => {
    if (!address || !isConnected || !reader || !vault) return undefined
    return vaultEngineConfig({ user: address, vault, chainId, usdcDecimals, deployBlock })
  }, [address, isConnected, reader, vault, chainId, usdcDecimals, deployBlock])

  return useEngine(cfg, reader)
}
