import { getAddress, isAddress, parseAbi, type Address } from 'viem'

/** A third-party Morpho Vault V2 as reported by Morpho's public API. Never trusted for transactions: the SDK re-reads it onchain. */
export interface MorphoVaultInfo {
  address: Address
  name: string
  assetAddress: Address
  assetSymbol: string
  assetDecimals: number
  tvlUsd: number
  /** Assets that can currently be withdrawn, in asset base units (API estimate, not a guarantee). */
  liquidity: bigint
  netApy: number
  performanceFee: number
  curators: string[]
  owner?: Address
}

const ENDPOINT = 'https://api.morpho.org/graphql'

const QUERY = `query ($chainId: Int!) {
  vaultV2s(first: 40, where: { chainId_in: [$chainId] }, orderBy: TotalAssetsUsd, orderDirection: Desc) {
    items {
      address name listed
      asset { address symbol decimals }
      totalAssetsUsd liquidity netApy performanceFee
      curators { items { name } }
      owner { address }
    }
  }
}`

interface RawVault {
  address?: string
  name?: string
  listed?: boolean
  asset?: { address?: string; symbol?: string; decimals?: number }
  totalAssetsUsd?: number | null
  liquidity?: number | string | null
  netApy?: number | null
  performanceFee?: number | null
  curators?: { items?: { name?: string }[] } | null
  owner?: { address?: string } | null
}

function toBigInt(value: number | string | null | undefined): bigint {
  if (value === null || value === undefined) return 0n
  try {
    return BigInt(typeof value === 'number' ? Math.trunc(value) : value)
  } catch {
    return 0n
  }
}

/** Lists listed Morpho vaults on a chain whose asset is `asset` (USDC), largest first. Throws on API or network errors. */
export async function fetchMorphoVaults(chainId: number, asset: Address, signal?: AbortSignal): Promise<MorphoVaultInfo[]> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { chainId } }),
    signal,
  })
  if (!res.ok) throw new Error(`Morpho API responded ${res.status}`)
  const json = (await res.json()) as { data?: { vaultV2s?: { items?: RawVault[] } } | null; errors?: { message?: string }[] }
  if (json.errors?.length || !json.data) throw new Error(json.errors?.[0]?.message ?? 'Morpho API returned no data')

  const out: MorphoVaultInfo[] = []
  for (const v of json.data.vaultV2s?.items ?? []) {
    if (!v.address || !isAddress(v.address) || !v.asset?.address || !isAddress(v.asset.address)) continue
    if (!v.listed) continue
    if (getAddress(v.asset.address) !== getAddress(asset)) continue
    out.push({
      address: getAddress(v.address),
      name: v.name ?? 'Morpho vault',
      assetAddress: getAddress(v.asset.address),
      assetSymbol: v.asset.symbol ?? 'USDC',
      assetDecimals: v.asset.decimals ?? 6,
      tvlUsd: v.totalAssetsUsd ?? 0,
      liquidity: toBigInt(v.liquidity),
      netApy: v.netApy ?? 0,
      performanceFee: v.performanceFee ?? 0,
      curators: (v.curators?.items ?? []).map((c) => c.name ?? '').filter(Boolean),
      owner: v.owner?.address && isAddress(v.owner.address) ? getAddress(v.owner.address) : undefined,
    })
  }
  return out
}

/** The ERC-4626 reads the app needs from a Morpho vault (Vault V2 is ERC-4626 compliant). */
export const morphoVaultAbi = parseAbi([
  'function asset() view returns (address)',
  'function balanceOf(address) view returns (uint256)',
  'function convertToAssets(uint256 shares) view returns (uint256)',
  'function previewWithdraw(uint256 assets) view returns (uint256)',
  'function totalAssets() view returns (uint256)',
])
