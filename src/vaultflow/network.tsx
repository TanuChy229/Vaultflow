import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { usePublicClient } from 'wagmi'
import { getAddress, isAddress, type Address, type Chain, type PublicClient } from 'viem'
import { arc, arcTestnet } from 'viem/chains'
import { getUsdc, requireChain } from '@/onchain-facts'
import { checkPay, checkVault } from './verify'

export type VaultStatus = 'not-configured' | 'checking' | 'verified' | 'failed'

/**
 * Per-network VaultFlow configuration. Every address comes from the environment
 * (VITE_ keys, public values only) or from @/onchain-facts. Nothing is hardcoded.
 */
export interface VaultNetwork {
  chain: Chain
  chainId: number
  name: string
  isMainnet: boolean
  usdc: Address
  usdcDecimals: number
  explorerBase: string
  /** Address from the environment, before any onchain proof. Never used for transactions. */
  configuredVault?: Address
  /** Set ONLY after the contract passed the onchain check (code, token, reads). All vault features use this. */
  vault?: Address
  vaultStatus: VaultStatus
  /** First block to scan for vault events (deployment block). */
  deployBlock?: bigint
  /** Deposits and in-vault sends are allowed. Withdrawals only need `vault`. */
  depositsEnabled: boolean
  /** Why the vault or deposits are off, shown to the user. */
  depositsOffReason?: string
  /** VaultFlowPay address from the environment, before any onchain proof. */
  configuredPay?: Address
  /** Set ONLY after the payment contract passed the onchain check. Pay-with-receipt uses this. */
  pay?: Address
  payStatus: VaultStatus
  /** Why paying through the contract is off, shown to the user. */
  payOffReason?: string
}

const env = import.meta.env as Record<string, string | undefined>

function readAddress(key: string): Address | undefined {
  const value = env[key]?.trim()
  return value && isAddress(value) ? getAddress(value) : undefined
}

function readBlock(key: string): bigint | undefined {
  const value = env[key]?.trim()
  return value && /^\d+$/.test(value) ? BigInt(value) : undefined
}

const MAINNET_DEPOSITS_FLAG = env.VITE_VAULTFLOW_MAINNET_ENABLED === 'true'

function base(chain: Chain, isMainnet: boolean): VaultNetwork {
  const facts = requireChain(chain.id)
  const usdc = getUsdc(chain.id)
  if (!usdc) throw new Error(`USDC is not registered for chain ${chain.id}`)
  const configuredVault = readAddress(`VITE_VAULTFLOW_ADDRESS_${chain.id}`)
  const configuredPay = readAddress(`VITE_VAULTFLOWPAY_ADDRESS_${chain.id}`)
  return {
    chain,
    chainId: chain.id,
    name: facts.name === 'Arc' ? 'Arc Mainnet' : facts.name,
    isMainnet,
    usdc: getAddress(usdc.address),
    usdcDecimals: usdc.decimals,
    explorerBase: facts.explorerBase,
    configuredVault,
    vault: undefined,
    vaultStatus: configuredVault ? 'checking' : 'not-configured',
    deployBlock: readBlock(`VITE_VAULTFLOW_DEPLOY_BLOCK_${chain.id}`),
    depositsEnabled: false,
    configuredPay,
    pay: undefined,
    payStatus: configuredPay ? 'checking' : 'not-configured',
  }
}

export const NETWORKS: readonly VaultNetwork[] = [base(arc, true), base(arcTestnet, false)]

const STORAGE_KEY = 'vaultflow:network'

interface NetworkContextValue {
  network: VaultNetwork
  setChainId: (chainId: number) => void
}

const NetworkContext = createContext<NetworkContextValue | null>(null)

function initialChainId(): number {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY))
    if (NETWORKS.some((n) => n.chainId === stored)) return stored
  } catch {
    // localStorage can be unavailable inside sandboxed frames; fall back to mainnet.
  }
  return arc.id
}

/** Proves the configured payment contract is the real VaultFlowPay on this network before it is used. */
function usePayStatus(net: VaultNetwork): Pick<VaultNetwork, 'pay' | 'payStatus' | 'payOffReason'> {
  const client = usePublicClient({ chainId: net.chainId }) as PublicClient | undefined
  const configured = net.configuredPay
  const { data, isError } = useQuery({
    queryKey: ['pay-check', net.chainId, configured],
    enabled: Boolean(configured && client),
    retry: false,
    refetchInterval: (query) => (query.state.data?.ok ? 60_000 : 15_000),
    queryFn: async () => {
      if (!client || !configured) throw new Error('No client')
      const result = await checkPay(client, configured, net.chainId, net.usdc)
      if (!result.ok && result.transient) throw new Error(result.reason)
      return result
    },
  })
  return useMemo(() => {
    if (!configured) {
      return {
        pay: undefined,
        payStatus: 'not-configured' as const,
        payOffReason: net.isMainnet ? 'The VaultFlowPay payment contract has not been deployed to Arc mainnet yet.' : 'No VaultFlowPay contract is configured for this network.',
      }
    }
    if (!data) {
      return { pay: undefined, payStatus: 'checking' as const, payOffReason: isError ? 'Could not reach the network to verify the contract. Retrying.' : 'Verifying the payment contract onchain…' }
    }
    if (!data.ok) return { pay: undefined, payStatus: 'failed' as const, payOffReason: data.reason }
    return { pay: configured, payStatus: 'verified' as const, payOffReason: undefined }
  }, [net.isMainnet, configured, data, isError])
}

/** Proves the configured contract is the real VaultFlow on this network before it is treated as live. */
function useResolvedNetwork(net: VaultNetwork): VaultNetwork {
  const payState = usePayStatus(net)
  const client = usePublicClient({ chainId: net.chainId }) as PublicClient | undefined
  const configured = net.configuredVault
  const { data, isError } = useQuery({
    queryKey: ['vault-check', net.chainId, configured],
    enabled: Boolean(configured && client),
    retry: false,
    refetchInterval: (query) => (query.state.data?.ok ? 60_000 : 15_000),
    queryFn: async () => {
      if (!client || !configured) throw new Error('No client')
      const result = await checkVault(client, configured, net.chainId, net.usdc)
      // A network hiccup must not flip a verified vault off, so it surfaces as a query error.
      if (!result.ok && result.transient) throw new Error(result.reason)
      return result
    },
  })

  const vaultState = useMemo<VaultNetwork>(() => {
    if (!configured) {
      return {
        ...net,
        vaultStatus: 'not-configured',
        depositsOffReason: net.isMainnet
          ? 'The VaultFlow contract has not been deployed to Arc mainnet yet.'
          : 'No VaultFlow contract is configured for this network.',
      }
    }
    if (!data) {
      return {
        ...net,
        vaultStatus: 'checking',
        depositsOffReason: isError ? 'Could not reach the network to verify the contract. Retrying.' : 'Verifying the contract onchain…',
      }
    }
    if (!data.ok) return { ...net, vaultStatus: 'failed', depositsOffReason: data.reason }
    const flagBlocksDeposits = net.isMainnet && !MAINNET_DEPOSITS_FLAG
    return {
      ...net,
      vault: configured,
      vaultStatus: 'verified',
      depositsEnabled: !flagBlocksDeposits,
      depositsOffReason: flagBlocksDeposits ? 'Mainnet deposits stay off until the contract is independently security-reviewed and you enable them.' : undefined,
    }
  }, [net, configured, data, isError])
  return useMemo(() => ({ ...vaultState, ...payState }), [vaultState, payState])
}

export function NetworkProvider({ children }: { children: ReactNode }) {
  const [chainId, setChainIdState] = useState<number>(initialChainId)
  const selected = NETWORKS.find((n) => n.chainId === chainId) ?? NETWORKS[0]
  const network = useResolvedNetwork(selected)
  const value = useMemo<NetworkContextValue>(
    () => ({
      network,
      setChainId: (next) => {
        setChainIdState(next)
        try {
          window.localStorage.setItem(STORAGE_KEY, String(next))
        } catch {
          // Preference is optional.
        }
      },
    }),
    [network],
  )
  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>
}

export function useVaultNetwork(): NetworkContextValue {
  const ctx = useContext(NetworkContext)
  if (!ctx) throw new Error('useVaultNetwork must be used inside NetworkProvider')
  return ctx
}
