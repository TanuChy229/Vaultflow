import { useQuery } from '@tanstack/react-query'
import { createPublicClient, erc20Abi, http, type Address } from 'viem'
import type { CircleChain } from './kit'

/** Real USDC balance of `address` on any Circle-supported EVM chain, read from that chain's own RPC. */
export function useUsdcBalance(chain: Extract<CircleChain, { type: 'evm' }> | undefined, address: Address | undefined) {
  return useQuery({
    queryKey: ['circle-usdc-balance', chain?.chain, address],
    enabled: Boolean(chain?.usdcAddress && address),
    refetchInterval: 20_000,
    retry: 1,
    queryFn: async () => {
      const client = createPublicClient({ transport: http(chain!.rpcEndpoints[0]) })
      return client.readContract({ address: chain!.usdcAddress as Address, abi: erc20Abi, functionName: 'balanceOf', args: [address as Address] })
    },
  })
}
