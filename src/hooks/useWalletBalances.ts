import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAccount, usePublicClient } from 'wagmi'
import { erc20Abi, type Address, type PublicClient } from 'viem'
import type { VaultNetwork } from '@/vaultflow/network'

const REFRESH_MS = 10_000

/** One balance read: a value only after a successful query, otherwise loading or an explicit error. */
export interface ReadState {
  value?: bigint
  loading: boolean
  error?: string
}

export interface WalletBalances {
  address?: Address
  /** Native gas balance from eth_getBalance (18 decimals). The same funds as `erc20`. */
  native: ReadState
  /** USDC ERC-20 balanceOf (6 decimals). The view the app displays and sums with the vault. */
  erc20: ReadState
  /** Chain ID reported by the wallet provider itself (eth_chainId), if it answered. */
  providerChainId?: number
  fetching: boolean
  refresh: () => Promise<void>
}

function describe(error: unknown): string {
  const text = (error instanceof Error ? `${error.message} ${(error as { details?: string }).details ?? ''}` : String(error)).toLowerCase()
  if (text.includes('rate limit') || text.includes('429') || text.includes('too many')) {
    return 'The Arc RPC is rate limiting requests. Retrying.'
  }
  if (text.includes('failed to fetch') || text.includes('network') || text.includes('timeout')) {
    return 'Could not reach the Arc RPC. Retrying.'
  }
  return 'The balance query failed. Retrying.'
}

const queryOptions = {
  retry: 4,
  retryDelay: (attempt: number) => Math.min(1_000 * 2 ** attempt, 10_000),
  refetchInterval: REFRESH_MS,
  refetchOnWindowFocus: true,
  staleTime: 0,
} as const

/**
 * Reads the connected wallet's balance in both Arc views, each from its own RPC call and kept apart:
 * native eth_getBalance (18 decimals) and the USDC ERC-20 balanceOf (6 decimals).
 * Query keys include the address and chain, so an account or network change starts a fresh read
 * and never shows the previous account's number.
 */
export function useWalletBalances(network: VaultNetwork): WalletBalances {
  const { address, connector, isConnected, chainId: walletChainId } = useAccount()
  const client = usePublicClient({ chainId: network.chainId }) as PublicClient | undefined
  const enabled = Boolean(address && client && isConnected && walletChainId === network.chainId)

  const provider = useQuery({
    queryKey: ['provider-chain', connector?.uid, address, walletChainId],
    enabled: Boolean(address && connector && isConnected),
    retry: false,
    queryFn: async () => {
      const raw = await connector?.getProvider()
      const eip1193 = raw as { request?: (args: { method: string }) => Promise<unknown> } | undefined
      if (!eip1193?.request) throw new Error('Provider has no request method')
      return Number(await eip1193.request({ method: 'eth_chainId' }))
    },
  })

  const native = useQuery({
    queryKey: ['wallet-native', network.chainId, address],
    enabled,
    ...queryOptions,
    queryFn: async () => {
      if (!client || !address) throw new Error('No client')
      return client.getBalance({ address }) // eth_getBalance
    },
  })

  const erc20 = useQuery({
    queryKey: ['wallet-erc20', network.chainId, network.usdc, address],
    enabled,
    ...queryOptions,
    queryFn: async () => {
      if (!client || !address) throw new Error('No client')
      return client.readContract({ address: network.usdc, abi: erc20Abi, functionName: 'balanceOf', args: [address] })
    },
  })

  const toState = (q: typeof native): ReadState => ({
    value: q.data,
    loading: enabled && q.isPending && !q.isError,
    // Show the error only when there is no earlier successful value for this account and chain.
    error: q.isError && q.data === undefined ? describe(q.error) : undefined,
  })

  const refresh = useCallback(async () => {
    await Promise.allSettled([native.refetch(), erc20.refetch()])
  }, [native, erc20])

  return {
    address,
    native: toState(native),
    erc20: toState(erc20),
    providerChainId: provider.data,
    fetching: native.isFetching || erc20.isFetching,
    refresh,
  }
}
