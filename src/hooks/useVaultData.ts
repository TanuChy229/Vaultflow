import { useAccount, useReadContracts } from 'wagmi'
import { erc20Abi, type Address, type ContractFunctionParameters } from 'viem'
import { vaultFlowAbi } from '@/vaultflow/abi'
import type { VaultNetwork } from '@/vaultflow/network'
import { useWalletBalances, type WalletBalances } from './useWalletBalances'

const REFRESH_MS = 10_000

export interface VaultData {
  address?: Address
  /** Wallet balances: native (18 decimals) and ERC-20 (6 decimals) kept apart. */
  wallet: WalletBalances
  /** Wallet USDC (ERC-20 view, 6 decimals). Undefined until a read succeeds. */
  walletUsdc?: bigint
  /** Ledger balance in the VaultFlow contract (separate from the wallet). */
  vaultBalance?: bigint
  allowance?: bigint
  totalDeposits?: bigint
  totalCap?: bigint
  userCap?: bigint
  totalAssets?: bigint
  paused?: boolean
  owner?: Address
  /** True while the vault reads are loading for the first time. */
  vaultLoading: boolean
  /** Set when any vault read failed. Wallet balances are unaffected. */
  vaultError?: string
  fetching: boolean
  refresh: () => Promise<void>
}

/** Live balances and vault state straight from the chain. Wallet reads never depend on the vault. */
export function useVaultData(network: VaultNetwork): VaultData {
  const { address } = useAccount()
  const { chainId, usdc, vault } = network
  const wallet = useWalletBalances(network)

  const contracts: ContractFunctionParameters[] = []
  if (vault) {
    if (address) {
      contracts.push(
        { address: usdc, abi: erc20Abi, functionName: 'allowance', args: [address, vault] },
        { address: vault, abi: vaultFlowAbi, functionName: 'balanceOf', args: [address] },
      )
    }
    for (const functionName of ['totalDeposits', 'totalCap', 'userCap', 'totalAssets', 'paused', 'owner'] as const) {
      contracts.push({ address: vault, abi: vaultFlowAbi, functionName })
    }
  }

  const { data, isLoading, isError, refetch, isFetching } = useReadContracts({
    contracts: contracts.map((c) => ({ ...c, chainId })),
    allowFailure: true,
    query: {
      enabled: contracts.length > 0,
      refetchInterval: REFRESH_MS,
      retry: 3,
      retryDelay: (n) => Math.min(1_000 * 2 ** n, 8_000),
    },
  })

  // Results arrive in the same order as `contracts`; walk them with a cursor.
  let cursor = 0
  const next = <T,>(): T | undefined => {
    const item = data?.[cursor++]
    if (item?.status !== 'success') return undefined
    const result: unknown = item.result
    return result as T
  }
  const allowance = address && vault ? next<bigint>() : undefined
  const vaultBalance = address && vault ? next<bigint>() : undefined
  const totalDeposits = vault ? next<bigint>() : undefined
  const totalCap = vault ? next<bigint>() : undefined
  const userCap = vault ? next<bigint>() : undefined
  const totalAssets = vault ? next<bigint>() : undefined
  const paused = vault ? next<boolean>() : undefined
  const owner = vault ? next<Address>() : undefined

  const anyFailed = Boolean(data?.some((r) => r.status === 'failure'))
  const vaultError = vault && (isError || anyFailed) ? 'Could not read the vault contract. Retrying.' : undefined

  return {
    address,
    wallet,
    walletUsdc: wallet.erc20.value,
    vaultBalance,
    allowance,
    totalDeposits,
    totalCap,
    userCap,
    totalAssets,
    paused,
    owner,
    vaultLoading: Boolean(vault) && isLoading,
    vaultError,
    fetching: wallet.fetching || isFetching,
    refresh: async () => {
      await Promise.allSettled([wallet.refresh(), contracts.length > 0 ? refetch() : Promise.resolve()])
    },
  }
}
