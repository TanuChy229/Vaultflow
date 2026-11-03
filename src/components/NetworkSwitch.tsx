import { NETWORKS, useVaultNetwork } from '@/vaultflow/network'
import { cn } from '@/lib/cn'

/** Segmented Mainnet / Testnet control with 44px targets. Selected state is unmistakable, not just a color. */
export function NetworkSwitch({ className, tone = 'light' }: { className?: string; tone?: 'light' | 'dark' }) {
  const dark = tone === 'dark'
  const { network, setChainId } = useVaultNetwork()
  return (
    <div
      className={cn('grid grid-cols-2 gap-1 rounded-2xl p-1', className)}
      style={dark ? { background: 'var(--surface-2)', border: '1px solid var(--line)' } : { background: 'var(--surface)' }}
      role="radiogroup"
      aria-label="Network"
    >
      {NETWORKS.map((n) => {
        const selected = n.chainId === network.chainId
        return (
          <button
            key={n.chainId}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setChainId(n.chainId)}
            className={cn(
              'flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition-all active:scale-[0.98]',
              selected ? 'text-[color:var(--ink)]' : 'text-[color:var(--muted)] hover:bg-[var(--surface-3)]',
            )}
            style={selected ? { background: 'var(--surface-3)', boxShadow: 'inset 0 0 0 1px var(--surface-3)' } : undefined}
          >
            <span
              className="size-2 rounded-full"
              style={{ background: n.isMainnet ? 'var(--accent-hover)' : 'var(--warn)', opacity: selected ? 1 : 0.6 }}
              aria-hidden
            />
            <span>{n.isMainnet ? 'Mainnet' : 'Testnet'}</span>
            <span className={cn('mono hidden text-[10px] font-normal min-[380px]:inline', selected ? 'text-[color:var(--ink-2)]' : dark ? 'text-[color:var(--muted)]' : 'text-[color:var(--muted)]')}>{n.chainId}</span>
          </button>
        )
      })}
    </div>
  )
}
