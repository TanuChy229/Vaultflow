import { ChevronRight, Loader2, Sprout } from 'lucide-react'
import { useMorphoVaults } from '@/morpho/hooks'
import { morphoSupported } from '@/morpho/hooks'
import type { VaultNetwork } from '@/vaultflow/network'
import { glass } from './ui'

const usd = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : `$${n.toFixed(0)}`)

/** The largest listed Morpho USDC vaults on Arc, straight from Morpho's API. A shortcut into the Morpho page. */
export function MorphoDiscovery({ network, onExplore }: { network: VaultNetwork; onExplore: () => void }) {
  const vaults = useMorphoVaults(network)
  const supported = morphoSupported(network)
  const top = vaults.data?.slice(0, 3) ?? []

  return (
    <section className="rounded-[28px] p-5" style={glass.card} aria-labelledby="discovery-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="discovery-title" className="display flex items-center gap-2 text-base font-bold">
          <Sprout className="size-4" style={{ color: 'var(--accent-hover)' }} aria-hidden /> Morpho vault discovery
        </h2>
        <button type="button" onClick={onExplore} className="flex min-h-10 items-center gap-0.5 rounded-full px-2 text-xs font-semibold transition-all active:scale-95" style={{ color: 'var(--accent-hover)' }}>
          Explore <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
      {!supported ? (
        <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>Morpho vaults are live on Arc Mainnet only. Switch to Mainnet to browse them.</p>
      ) : vaults.isPending ? (
        <p className="mt-3 flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}>
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading vaults from Morpho…
        </p>
      ) : vaults.isError ? (
        <p className="mt-2 text-sm" style={{ color: 'var(--danger)' }}>Could not load Morpho vaults right now.</p>
      ) : top.length === 0 ? (
        <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>No USDC vaults are listed right now.</p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {top.map((v) => (
            <li key={v.address} className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5" style={glass.inner}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{v.name}</span>
                <span className="block truncate text-[11px]" style={{ color: 'var(--muted)' }}>{v.curators[0] ?? 'Unknown curator'} · {usd(v.tvlUsd)} deposited</span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums" style={{ color: 'var(--success)' }}>{(v.netApy * 100).toFixed(2)}% <span className="text-[10px] font-medium" style={{ color: 'var(--muted)' }}>APY</span></span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>Listed by Morpho. APY is variable and not guaranteed. VaultFlow has not audited these vaults.</p>
    </section>
  )
}
