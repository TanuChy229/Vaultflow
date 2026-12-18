import type { BridgeParams } from '@circle-fin/app-kit'
import type { Chain } from 'viem'
import { arbitrum, arbitrumSepolia, arc, arcTestnet, avalanche, avalancheFuji, base, baseSepolia, mainnet, optimism, optimismSepolia, polygon, polygonAmoy, sepolia } from 'viem/chains'

/** Chain identifier string the Circle SDKs expect, e.g. "Arc" or "Base_Sepolia". */
export type CircleChainId = BridgeParams['from']['chain']

export interface CircleChain {
  /** SDK chain string, e.g. "Arc". Cast to CircleChainId only where it is handed to a Circle SDK call. */
  id: string
  label: string
  chain: Chain
}

const c = (id: string, label: string, chain: Chain): CircleChain => ({ id, label, chain })

/** EVM chains offered in the cross-chain screens. Circle's SDK rejects any route it does not support at runtime. */
const MAINNET: readonly CircleChain[] = [
  c('Arc', 'Arc', arc),
  c('Ethereum', 'Ethereum', mainnet),
  c('Base', 'Base', base),
  c('Arbitrum', 'Arbitrum', arbitrum),
  c('Optimism', 'OP Mainnet', optimism),
  c('Polygon', 'Polygon', polygon),
  c('Avalanche', 'Avalanche', avalanche),
]

const TESTNET: readonly CircleChain[] = [
  c('Arc_Testnet', 'Arc Testnet', arcTestnet),
  c('Ethereum_Sepolia', 'Ethereum Sepolia', sepolia),
  c('Base_Sepolia', 'Base Sepolia', baseSepolia),
  c('Arbitrum_Sepolia', 'Arbitrum Sepolia', arbitrumSepolia),
  c('Optimism_Sepolia', 'OP Sepolia', optimismSepolia),
  c('Polygon_Amoy_Testnet', 'Polygon Amoy', polygonAmoy),
  c('Avalanche_Fuji', 'Avalanche Fuji', avalancheFuji),
]

export function circleChains(isMainnet: boolean): readonly CircleChain[] {
  return isMainnet ? MAINNET : TESTNET
}

export const ALL_CIRCLE_CHAINS: readonly Chain[] = [...MAINNET, ...TESTNET].map((x) => x.chain)
