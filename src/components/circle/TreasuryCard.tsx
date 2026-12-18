import { Loader2 } from 'lucide-react'
import { parseUnits } from 'viem'
import { useUnified } from '@/circle/useUnified'
import type { VaultData } from '@/hooks/useVaultData'
import { useMorphoChoice, useMorphoPosition, useMorphoVaults } from '@/morpho/hooks'
import { fmtExact } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { glass } from '../ui'
import { CircleBadge } from './CircleBadge'

interface Row {
  label: string
  note: string
  /** Raw USDC base units (6 decimals); undefined while loading or unavailable. */
  value?: bigint
  state: 'ok' | 'loading' | 'error' | 'none'
}

/**
 * Every holding the dashboard can see, each read from its own source. The wallet balance is the ERC-20 USDC view
 * (Arc's native gas balance is the same funds, so it is never added). Gateway, vault and Morpho are separate custody.
 */
export function TreasuryCard({ network, data }: { network: VaultNetwork; data: VaultData }) {
  const d = network.usdcDecimals
  const connected = Boolean(data.address)
  const gateway = useUnified(network.isMainnet).balances
  const vaults = useMorphoVaults(network)
  const { choice } = useMorphoChoice(network)
  const selected = vaults.data?.find((v) => v.address === choice)
  const morpho = useMorphoPosition(network, selected)

  const rows: Row[] = [
    { label: 'Wallet USDC', note: 'In your wallet on Arc', value: data.wallet.erc20.value, state: !connected ? 'none' : data.wallet.erc20.value !== undefined ? 'ok' : data.wallet.erc20.error ? 'error' : 'loading' },
    {
      label: 'VaultFlow vault',
      note: network.vault ? 'Deposited in your vault' : 'Vault not live',
      value: data.vaultBalance,
      state: !network.vault || !connected ? 'none' : data.vaultBalance !== undefined ? 'ok' : data.vaultError ? 'error' : 'loading',
    },
    {
      label: 'Morpho position',
      note: selected ? selected.name : 'No Morpho vault chosen',
      value: morpho.assets,
      state: !selected || !connected ? 'none' : morpho.assets !== undefined ? 'ok' : morpho.error ? 'error' : 'loading',
    },
    {
      label: 'Gateway balance',
      note: 'Unified balance across chains',
      value: gateway.data ? parseUnits(gateway.data.total, 6) : undefined,
      state: !connected ? 'none' : gateway.data ? 'ok' : gateway.isError ? 'error' : 'loading',
    },
  ]

  const counted = rows.filter((r) => r.state === 'ok')
  const pending = rows.some((r) => r.state === 'loading' || r.state === 'error')
  const total = counted.reduce((sum, r) => sum + (r.value ?? 0n), 0n)

  return (
    <section className="rounded-[28px] p-5" style={glass.card} aria-labelledby="treasury-title">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id="treasury-title" className="display text-lg font-bold">Total USDC treasury</h2>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>All holdings on {network.name}, each read from its own source</p>
        </div>
        <CircleBadge label="USDC" />
      </div>

      {!connected ? (
        <p className="mt-4 text-sm" style={{ color: 'var(--muted)' }}>Connect your wallet to see your treasury. Nothing is shown until it is read from the chain.</p>
      ) : (
        <>
          <p className="display mt-3 text-4xl font-semibold tabular-nums" aria-live="polite">
            {fmtExact(total, d)} <span className="text-base font-medium" style={{ color: 'var(--muted)' }}>USDC</span>
          </p>
          {pending && <p className="mt-1 flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--warn)' }}><Loader2 className="size-3 animate-spin" aria-hidden /> Total covers only the sources that have loaded.</p>}
          <ul className="mt-4 space-y-2">
            {rows.map((r) => {
              const share = r.state === 'ok' && total > 0n ? Number((r.value ?? 0n) * 1000n / total) / 10 : 0
              return (
                <li key={r.label} className="rounded-2xl p-3" style={glass.inner}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{r.label}</p>
                      <p className="truncate text-[11px]" style={{ color: 'var(--muted)' }}>{r.note}</p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">
                      {r.state === 'ok' ? fmtExact(r.value ?? 0n, d) : r.state === 'loading' ? <Loader2 className="size-4 animate-spin" aria-label="Loading" /> : r.state === 'error' ? <span style={{ color: 'var(--danger)' }}>Unavailable</span> : <span style={{ color: 'var(--subtle)' }}>n/a</span>}
                    </p>
                  </div>
                  {r.state === 'ok' && <div className="mt-2 h-1 overflow-hidden rounded-full" style={{ background: 'var(--surface-3)' }}><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${share}%`, background: 'var(--accent)' }} /></div>}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
