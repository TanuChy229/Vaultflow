import { useQuery } from '@tanstack/react-query'
import { usePublicClient } from 'wagmi'
import type { PublicClient } from 'viem'
import { Fuel } from 'lucide-react'
import { Amount, gasTokenDecimalsFor, gasTokenToUsdc } from '@/onchain-money'

interface Props {
  chainId: number
  /** Only estimate once the form is valid. */
  enabled: boolean
  /** Stable string describing the inputs (never a bigint: query keys must serialize). */
  id: string
  /** Returns the gas units the pending transaction is expected to use. */
  estimateGas: (client: PublicClient) => Promise<bigint>
  note?: string
}

/** Live network-fee estimate (gas x current gas price), shown in USDC, the gas token on Arc. */
export function FeeEstimate({ chainId, enabled, id, estimateGas, note }: Props) {
  const client = usePublicClient({ chainId }) as PublicClient | undefined
  const { data, isFetching, isError } = useQuery({
    queryKey: ['fee-estimate', chainId, id],
    enabled: enabled && Boolean(client),
    retry: false,
    staleTime: 10_000,
    queryFn: async () => {
      if (!client) throw new Error('No client')
      const [gas, price] = await Promise.all([estimateGas(client), client.getGasPrice()])
      // gas x price is in native (18-decimal) units; convert to the 6-decimal USDC view for display.
      const native = Amount.fromRaw(gas * price, gasTokenDecimalsFor(chainId))
      return gasTokenToUsdc(chainId, native, 'trunc').raw.toString()
    },
  })

  if (!enabled) return null
  let text = 'Estimating network fee…'
  if (!isFetching && isError) text = 'Fee estimate unavailable'
  else if (data !== undefined) {
    const usdc = Amount.fromRaw(BigInt(data), 6).toFixed(4)
    text = `Estimated network fee ≈ ${usdc === '0.0000' ? '< 0.0001' : usdc} USDC${note ? ` ${note}` : ''}`
  }
  return (
    <p className="flex items-center gap-1.5 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
      <Fuel className="size-3.5" aria-hidden /> {text}
    </p>
  )
}
