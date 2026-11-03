import { useCallback, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAccount, usePublicClient } from 'wagmi'
import { getAddress, isAddress, type Address } from 'viem'
import type { VaultNetwork } from '@/vaultflow/network'
import { fetchMorphoVaults, morphoVaultAbi, type MorphoVaultInfo } from './api'

/** Morpho is live on Arc mainnet only. Its API does not index Arc testnet. */
export function morphoSupported(network: VaultNetwork): boolean {
  return network.chainId === 5042
}

const STORAGE_KEY = 'vaultflow:morpho-vault'

/** The vault the user explicitly chose. There is no default: nothing is selected until the user picks one. */
export function useMorphoChoice(network: VaultNetwork) {
  const key = `${STORAGE_KEY}:${network.chainId}`
  const read = useCallback((): Address | undefined => {
    try {
      const v = window.localStorage.getItem(key)
      return v && isAddress(v) ? getAddress(v) : undefined
    } catch {
      return undefined
    }
  }, [key])
  // Derived during render: an in-memory override wins, otherwise the persisted choice for this network.
  const [override, setOverride] = useState<{ key: string; value?: Address }>()
  const choice = override?.key === key ? override.value : read()
  const setChoice = useCallback(
    (next: Address | undefined) => {
      setOverride({ key, value: next })
      try {
        if (next) window.localStorage.setItem(key, next)
        else window.localStorage.removeItem(key)
      } catch {
        // Preference is optional.
      }
    },
    [key],
  )
  return { choice, setChoice }
}

export function useMorphoVaults(network: VaultNetwork) {
  return useQuery({
    queryKey: ['morpho-vaults', network.chainId, network.usdc],
    enabled: morphoSupported(network),
    staleTime: 60_000,
    refetchInterval: 90_000,
    retry: 2,
    queryFn: ({ signal }) => fetchMorphoVaults(network.chainId, network.usdc, signal),
  })
}

export interface MorphoPosition {
  shares?: bigint
  assets?: bigint
  loading: boolean
  error?: string
  refetch: () => void
}

/** The connected wallet's real position in a Morpho vault, read from the vault contract itself. */
export function useMorphoPosition(network: VaultNetwork, vault: MorphoVaultInfo | undefined): MorphoPosition {
  const { address } = useAccount()
  const client = usePublicClient({ chainId: network.chainId })
  const enabled = Boolean(vault && address && client)
  const q = useQuery({
    queryKey: ['morpho-position', network.chainId, vault?.address, address],
    enabled,
    refetchInterval: 12_000,
    retry: 3,
    queryFn: async () => {
      if (!client || !vault || !address) throw new Error('Not ready')
      const shares = await client.readContract({ address: vault.address, abi: morphoVaultAbi, functionName: 'balanceOf', args: [address] })
      const assets = shares === 0n ? 0n : await client.readContract({ address: vault.address, abi: morphoVaultAbi, functionName: 'convertToAssets', args: [shares] })
      return { shares, assets }
    },
  })
  return {
    shares: q.data?.shares,
    assets: q.data?.assets,
    loading: enabled && q.isPending,
    error: q.isError ? 'Could not read your position. Try again.' : undefined,
    refetch: () => void q.refetch(),
  }
}
