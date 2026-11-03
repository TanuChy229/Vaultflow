import { NETWORKS, useVaultNetwork } from '@/vaultflow/network'
import { cn } from '@/lib/cn'

/** Segmented Mainnet / Testnet control with 44px targets. Selected state is unmistakable, not just a color. */
export function NetworkSwitch({ className, tone = 'light' }: { className?: string; tone?: 'light' | 'dark' }) {
  const dark = tone === 'dark'
  const { network, setChainId } = useVaultNetwork()
  return (
    <div
      className={cn('grid grid-cols-2 gap-1 rounded-2xl p-1', className)}
      style={dark ? { background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)' } : { background: 'rgba(11,36,71,0.07)' }}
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
              selected ? 'text-white shadow-md' : dark ? 'text-white/75 hover:bg-white/10' : 'hover:bg-white/60',
            )}
            style={selected ? { background: dark ? 'linear-gradient(135deg, #2f7bff 0%, #06b6d4 100%)' : 'linear-gradient(135deg, #0b2447 0%, #0f3460 100%)', boxShadow: dark ? '0 0 0 1px rgba(255,255,255,0.25), 0 8px 22px rgba(47,123,255,0.5)' : '0 6px 14px rgba(11,36,71,0.28)' } : dark ? undefined : { color: 'var(--ink-2)' }}
          >
            <span
              className="size-2 rounded-full"
              style={{ background: n.isMainnet ? 'var(--cyan-400)' : '#f59e0b', boxShadow: selected ? '0 0 0 3px rgba(255,255,255,0.18)' : undefined }}
              aria-hidden
            />
            <span>{n.isMainnet ? 'Mainnet' : 'Testnet'}</span>
            <span className={cn('mono hidden text-[10px] font-normal min-[380px]:inline', selected ? 'text-white/80' : dark ? 'text-white/55' : 'text-slate-500')}>{n.chainId}</span>
          </button>
        )
      })}
    </div>
  )
}
