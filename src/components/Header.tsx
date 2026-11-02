import { ConnectKitButton } from 'connectkit'
import { NETWORKS, useVaultNetwork } from '@/vaultflow/network'
import { cn } from '@/lib/cn'
import { glass } from './ui'

export function Header() {
  const { network, setChainId } = useVaultNetwork()
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
      <div className="flex items-center gap-2">
        <span className="flex size-8 items-center justify-center rounded-xl text-white" style={{ background: 'var(--accent)' }} aria-hidden>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M2 4l6 8 6-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="display text-lg font-bold">VaultFlow</span>
      </div>

      <div className="order-3 flex w-full items-center sm:order-none sm:w-auto sm:gap-2">
        <div className="flex w-full rounded-full p-0.5 sm:w-auto" style={glass.pill} role="radiogroup" aria-label="Network">
          {NETWORKS.map((n) => (
            <button
              key={n.chainId}
              type="button"
              role="radio"
              aria-checked={n.chainId === network.chainId}
              onClick={() => setChainId(n.chainId)}
              className={cn('min-h-10 flex-1 rounded-full px-3 text-xs font-semibold transition-colors sm:flex-none', n.chainId === network.chainId ? 'text-white' : 'text-slate-600')}
              style={n.chainId === network.chainId ? { background: 'var(--accent)' } : undefined}
            >
              {n.isMainnet ? 'Mainnet' : 'Testnet'}
            </button>
          ))}
        </div>
      </div>
      <div className="order-2 sm:order-none">
        <ConnectKitButton showBalance={false} />
      </div>
    </header>
  )
}
