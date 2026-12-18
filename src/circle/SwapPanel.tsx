import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownUp, ExternalLink, Info } from 'lucide-react'
import { useState } from 'react'
import { erc20Abi, parseUnits, type Address } from 'viem'
import { useAccount, usePublicClient } from 'wagmi'
import { toast } from 'sonner'
import { AmountField } from '@/components/AmountField'
import { TxButton } from '@/components/TxButton'
import { glass } from '@/components/ui'
import { addSessionTx } from '@/hooks/sessionTxs'
import { parseOnchainError } from '@/vaultflow/errors'
import type { VaultNetwork } from '@/vaultflow/network'
import { adapterForChain, getKit, type EvmChain } from './kit'

type SwapToken = 'USDC' | 'EURC'
const SLIPPAGE_CHOICES = [
  { bps: 50, label: '0.5%' },
  { bps: 100, label: '1%' },
  { bps: 300, label: '3%' },
] as const

/** Adds a finished swap to the notification list. */
function recordSwap(hash: `0x${string}`, chainId: number, account: Address, label: string) {
  addSessionTx({ hash, chainId, account, label, status: 'confirmed', submittedAt: Date.now() })
}

/**
 * Same-chain USDC and EURC swap on Arc through Circle App Kit (keyless, routed by a swap provider).
 * Nothing runs automatically: the quote is an estimate, and the swap only happens when you press Swap.
 */
export function SwapPanel({ network }: { network: VaultNetwork }) {
  const kit = getKit()
  const chain = kit.getSupportedChains().find((c): c is EvmChain => c.type === 'evm' && c.chainId === network.chainId)
  const swapChain = network.isMainnet ? 'Arc' : 'Arc_Testnet'
  const { address, connector } = useAccount()
  const client = usePublicClient({ chainId: network.chainId })
  const queryClient = useQueryClient()

  const [tokenIn, setTokenIn] = useState<SwapToken>('USDC')
  const tokenOut: SwapToken = tokenIn === 'USDC' ? 'EURC' : 'USDC'
  const [amount, setAmount] = useState('')
  const [slippageBps, setSlippageBps] = useState<number>(100)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ hash?: string; url?: string; out?: string } | undefined>()

  const tokenAddress = (t: SwapToken): Address | undefined => (t === 'USDC' ? network.usdc : (chain?.eurcAddress as Address | undefined))

  const balance = useQuery({
    queryKey: ['swap-balance', network.chainId, address, tokenIn],
    enabled: Boolean(address && client && tokenAddress(tokenIn)),
    refetchInterval: 12_000,
    queryFn: () => client!.readContract({ address: tokenAddress(tokenIn)!, abi: erc20Abi, functionName: 'balanceOf', args: [address!] }),
  })

  let raw: bigint | undefined
  try {
    raw = amount && Number(amount) > 0 ? parseUnits(amount, 6) : undefined
  } catch {
    raw = undefined
  }
  const insufficient = raw !== undefined && balance.data !== undefined && raw > balance.data
  const valid = raw !== undefined && !insufficient && Boolean(chain)

  const estimate = useQuery({
    queryKey: ['swap-estimate', network.chainId, address, tokenIn, amount, slippageBps],
    enabled: valid && Boolean(connector),
    retry: false,
    staleTime: 10_000,
    queryFn: async () => {
      const adapter = await adapterForChain(connector!)
      return kit.estimateSwap({ from: { adapter, chain: swapChain }, tokenIn, tokenOut, amountIn: amount, config: { slippageBps } })
    },
  })

  const doSwap = async () => {
    if (!connector || !address || !chain) return
    setBusy(true)
    setDone(undefined)
    try {
      const adapter = await adapterForChain(connector, chain)
      const result = await kit.swap({ from: { adapter, chain: swapChain }, tokenIn, tokenOut, amountIn: amount, config: { slippageBps } })
      setDone({ hash: result.txHash, url: result.explorerUrl, out: result.amountOut })
      if (result.txHash) recordSwap(result.txHash as `0x${string}`, network.chainId, address, `Swap ${tokenIn} to ${tokenOut}`)
      toast.success('Swap submitted')
      setAmount('')
      await queryClient.invalidateQueries()
    } catch (e) {
      toast.error(parseOnchainError(e).message)
    } finally {
      setBusy(false)
    }
  }

  const est = estimate.data
  const estimatedOut = est ? String(est.estimatedOutput?.amount ?? '') : ''

  if (!chain || !tokenAddress('EURC')) {
    return (
      <p className="rounded-2xl p-4 text-sm text-pretty" style={glass.inner}>
        Swap is not available on {network.name} yet.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <AmountField id="swap-amount" value={amount} onChange={setAmount} balance={balance.data} decimals={6} balanceLabel={`${tokenIn} balance`} disabled={busy} />
        <div className="flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5" style={glass.inner}>
          <span className="text-xs font-semibold">
            {tokenIn} <span style={{ color: 'var(--muted)' }}>to</span> {tokenOut}
          </span>
          <button type="button" onClick={() => setTokenIn(tokenOut)} disabled={busy} aria-label={`Swap direction: now ${tokenOut} to ${tokenIn}`} className="flex size-10 items-center justify-center rounded-full transition-all hover:bg-[var(--surface-3)] active:scale-90 disabled:opacity-50" style={{ background: 'var(--surface-2)' }}>
            <ArrowDownUp className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div role="radiogroup" aria-label="Slippage tolerance" className="flex items-center gap-1.5">
        <span className="mr-1 text-xs" style={{ color: 'var(--muted)' }}>
          Slippage
        </span>
        {SLIPPAGE_CHOICES.map((c) => (
          <button key={c.bps} type="button" role="radio" aria-checked={slippageBps === c.bps} onClick={() => setSlippageBps(c.bps)} className="min-h-9 rounded-full px-3 text-xs font-semibold transition-colors" style={slippageBps === c.bps ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : { ...glass.pill, color: 'var(--muted)' }}>
            {c.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl p-3 text-xs" style={glass.inner} aria-live="polite">
        {!valid ? (
          <span style={{ color: insufficient ? 'var(--danger)' : 'var(--muted)' }}>{insufficient ? `Amount is above your ${tokenIn} balance.` : 'Enter an amount to see an estimate.'}</span>
        ) : estimate.isFetching ? (
          <span style={{ color: 'var(--muted)' }}>Getting an estimate…</span>
        ) : estimate.isError ? (
          <span style={{ color: 'var(--danger)' }}>No estimate: {parseOnchainError(estimate.error).message}</span>
        ) : (
          <span>
            You receive about <strong className="tabular-nums">{estimatedOut}</strong> {tokenOut}. The estimate can change before the swap runs.
          </span>
        )}
      </div>

      <p className="flex items-start gap-2 text-[11px] text-pretty" style={{ color: 'var(--muted)' }}>
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>
          Swaps are routed through a swap provider (a third-party aggregator or Circle) that can vary by route and is subject to its own terms.
          {network.isMainnet ? ' This moves real funds on mainnet. Start with a small amount.' : ''}
        </span>
      </p>

      <TxButton network={network} tone="send" label={`Swap ${tokenIn} to ${tokenOut}`} busy={busy} busyLabel="Swapping…" blocked={!valid ? 'Enter an amount' : estimate.isError ? 'No route for this amount' : undefined} onClick={() => void doSwap()} />

      {done && (
        <p className="rounded-2xl p-3 text-xs text-pretty" style={glass.inner} role="status">
          Swap submitted{done.out ? `, received ${done.out} ${tokenOut}` : ''}.{' '}
          {done.url && (
            <a href={done.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--accent-hover)' }}>
              View transaction <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
        </p>
      )}
    </div>
  )
}
