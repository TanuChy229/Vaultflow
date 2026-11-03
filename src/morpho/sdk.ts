import { isRequirementApproval, morphoViemExtension } from '@morpho-org/morpho-sdk'
import type { Address, PublicClient } from 'viem'

/** Attaches the Morpho SDK (`client.morpho`) to a viem public client. Reads are onchain; nothing is signed here. */
export function withMorpho(client: PublicClient) {
  return client.extend(morphoViemExtension())
}

export type MorphoClient = ReturnType<typeof withMorpho>

/** The first ERC-20 approval the SDK says is missing, if any. Its spender is validated by the SDK against Morpho's own contracts. */
export function findApproval(requirements: readonly unknown[]): { token: Address; spender: Address } | undefined {
  for (const req of requirements) {
    if (isRequirementApproval(req)) return { token: req.to, spender: req.action.args.spender }
  }
  return undefined
}
