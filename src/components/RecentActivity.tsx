import { ChevronRight, Loader2 } from 'lucide-react'
import type { HistoryView } from '@/hooks/useEngine'
import type { Activity } from '@/history/types'
import type { VaultNetwork } from '@/vaultflow/network'
import { Row } from './ActivityList'
import { glass, shadows } from './ui'

/** The three newest real transactions (wallet transfers and vault activity merged). */
export function RecentActivity({ wallet, vault, network, connected, onViewAll }: { wallet: HistoryView<Activity>; vault: HistoryView<Activity>; network: VaultNetwork; connected: boolean; onViewAll: () => void }) {
  const merged = [...wallet.items, ...vault.items].sort((a, b) => (a.blockNumber === b.blockNumber ? b.logIndex - a.logIndex : a.blockNumber > b.blockNumber ? -1 : 1)).slice(0, 3)
  const searching = connected && merged.length === 0 && (wallet.busy || vault.busy)

  return (
    <section className="rounded-3xl p-4" style={{ ...glass.card, boxShadow: shadows.card }} aria-labelledby="recent-title">
      <div className="mb-1 flex items-center justify-between px-1">
        <h2 id="recent-title" className="display text-base font-bold">
          Recent activity
        </h2>
        <button type="button" onClick={onViewAll} className="flex min-h-10 items-center gap-0.5 rounded-full px-2 text-xs font-semibold transition-all active:scale-95" style={{ color: 'var(--accent-hover)' }}>
          View all <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
      {!connected ? (
        <p className="px-1 py-4 text-center text-sm" style={{ color: 'var(--muted)' }}>
          Connect your wallet on {network.name} to see your transactions.
        </p>
      ) : merged.length > 0 ? (
        <ul className="space-y-0.5">
          {merged.map((item) => (
            <Row key={item.id} item={item} network={network} />
          ))}
        </ul>
      ) : (
        <p className="flex items-center justify-center gap-2 px-1 py-4 text-center text-sm" style={{ color: 'var(--muted)' }}>
          {searching ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden /> Searching the chain…
            </>
          ) : (
            'No transactions found in the blocks searched yet.'
          )}
        </p>
      )}
    </section>
  )
}
