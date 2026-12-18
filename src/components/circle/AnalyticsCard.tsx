import { formatUnits } from 'viem'
import type { HistoryView } from '@/hooks/useEngine'
import type { Activity } from '@/history/types'
import type { VaultNetwork } from '@/vaultflow/network'
import { glass } from '../ui'

const IN: Activity['kind'][] = ['receive', 'vault-receive']
const OUT: Activity['kind'][] = ['send', 'vault-send']

const usdc = (a: Activity) => Number(formatUnits(a.amount, a.decimals))
const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Totals computed only from the transactions the history engine found onchain. No estimates, no placeholders. */
export function AnalyticsCard({ wallet, vault, network, connected }: { wallet: HistoryView<Activity>; vault: HistoryView<Activity>; network: VaultNetwork; connected: boolean }) {
  const all = [...wallet.items, ...vault.items]
  const sum = (kinds: Activity['kind'][]) => all.filter((a) => kinds.includes(a.kind)).reduce((s, a) => s + usdc(a), 0)
  const count = (kinds: Activity['kind'][]) => all.filter((a) => kinds.includes(a.kind)).length
  const stats = [
    { label: 'Received', value: sum(IN), n: count(IN), color: 'var(--success)' },
    { label: 'Sent', value: sum(OUT), n: count(OUT), color: 'var(--ink)' },
    { label: 'Deposited', value: sum(['deposit']), n: count(['deposit']), color: 'var(--accent-hover)' },
    { label: 'Withdrawn', value: sum(['withdraw']), n: count(['withdraw']), color: 'var(--warn)' },
  ]
  const volume = stats.reduce((s, x) => s + x.value, 0)

  return (
    <section className="rounded-[28px] p-5" style={glass.card} aria-labelledby="analytics-title">
      <h2 id="analytics-title" className="display text-lg font-bold">Transaction analytics</h2>
      <p className="text-xs" style={{ color: 'var(--muted)' }}>From the {all.length} transactions found onchain on {network.name}</p>
      {!connected ? (
        <p className="mt-4 text-sm" style={{ color: 'var(--muted)' }}>Connect your wallet to analyse your activity.</p>
      ) : all.length === 0 ? (
        <p className="mt-4 text-sm" style={{ color: 'var(--muted)' }}>{wallet.busy || vault.busy ? 'Searching the chain…' : 'No transactions found in the blocks searched yet.'}</p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {stats.map((s) => (
              <div key={s.label} className="rounded-2xl p-3" style={glass.inner}>
                <p className="text-[11px] font-medium" style={{ color: 'var(--muted)' }}>{s.label} · {s.n}</p>
                <p className="mt-0.5 text-base font-semibold tabular-nums" style={{ color: s.color }}>{money(s.value)} <span className="text-[10px] font-medium" style={{ color: 'var(--muted)' }}>USDC</span></p>
              </div>
            ))}
          </div>
          {volume > 0 && (
            <div className="mt-3 flex h-2 overflow-hidden rounded-full" style={{ background: 'var(--surface-3)' }} role="img" aria-label="Share of volume by type">
              {stats.map((s) => <div key={s.label} style={{ width: `${(s.value / volume) * 100}%`, background: s.color, opacity: 0.85 }} />)}
            </div>
          )}
          <p className="mt-3 text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>Only recent blocks are searched, so older activity is not counted.</p>
        </>
      )}
    </section>
  )
}
