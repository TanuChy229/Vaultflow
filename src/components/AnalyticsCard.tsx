import { useEffect, useMemo, useState } from 'react'
import type { HistoryView } from '@/hooks/useEngine'
import type { Activity, ActivityKind } from '@/history/types'
import { fmtExact } from '@/vaultflow/format'
import { glass } from './ui'

/** Moves an amount to 6-decimal USDC units. Both USDC rails are the same asset, so they can be summed once normalized. */
function toUsdcUnits(a: Activity): bigint {
  return a.decimals >= 6 ? a.amount / 10n ** BigInt(a.decimals - 6) : a.amount * 10n ** BigInt(6 - a.decimals)
}

const OUT: ActivityKind[] = ['send', 'deposit']
const IN: ActivityKind[] = ['receive', 'withdraw']
const DAY = 86_400

const TILES: { kind: ActivityKind; label: string }[] = [
  { kind: 'send', label: 'Sent' },
  { kind: 'receive', label: 'Received' },
  { kind: 'deposit', label: 'Deposited' },
  { kind: 'withdraw', label: 'Withdrawn' },
]

/**
 * Totals and a 7-day chart computed from your real transactions that VaultFlow has found on chain.
 * It only covers the blocks searched so far, which it says plainly. Nothing here is estimated or invented.
 */
export function AnalyticsCard({ wallet, vault, connected, compact = false }: { wallet: HistoryView<Activity>; vault: HistoryView<Activity>; connected: boolean; compact?: boolean }) {
  // The chart window follows the clock; refreshed each minute so a long-open page stays correct.
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 60_000)
    return () => clearInterval(t)
  }, [])
  const items = useMemo(() => [...wallet.items, ...vault.items], [wallet.items, vault.items])
  const stats = useMemo(() => {
    const byKind = new Map<ActivityKind, { count: number; total: bigint }>()
    for (const a of items) {
      const cur = byKind.get(a.kind) ?? { count: 0, total: 0n }
      byKind.set(a.kind, { count: cur.count + 1, total: cur.total + toUsdcUnits(a) })
    }
    const today = Math.floor(now / DAY)
    const days = Array.from({ length: 7 }, (_, i) => ({ day: today - 6 + i, inflow: 0n, outflow: 0n }))
    let undated = 0
    for (const a of items) {
      if (a.timestamp === undefined) {
        undated++
        continue
      }
      const slot = days.find((d) => d.day === Math.floor(a.timestamp! / DAY))
      if (!slot) continue
      if (IN.includes(a.kind)) slot.inflow += toUsdcUnits(a)
      else if (OUT.includes(a.kind)) slot.outflow += toUsdcUnits(a)
    }
    const max = days.reduce((m, d) => (d.inflow > m ? d.inflow : d.outflow > m ? d.outflow : m), 0n)
    return { byKind, days, max, undated }
  }, [items, now])

  const busy = wallet.busy || vault.busy
  const searched = wallet.reachedStart ? 'all history found' : 'the most recent blocks searched'

  return (
    <section className="rounded-[28px] p-5" style={glass.card} aria-labelledby="analytics-title">
      <h2 id="analytics-title" className="display text-base font-bold">
        Transaction analytics
      </h2>
      {!connected ? (
        <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>Connect your wallet to see analytics from your transactions.</p>
      ) : items.length === 0 ? (
        <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>{busy ? 'Searching the chain…' : 'No transactions found in the blocks searched yet, so there is nothing to total.'}</p>
      ) : (
        <>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            From {items.length} real transaction{items.length === 1 ? '' : 's'} ({searched}).
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TILES.map((t) => {
              const s = stats.byKind.get(t.kind)
              return (
                <li key={t.kind} className="rounded-2xl p-3" style={glass.inner}>
                  <p className="text-[11px] font-medium" style={{ color: 'var(--muted)' }}>{t.label}</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums">{fmtExact(s?.total ?? 0n, 6)}</p>
                  <p className="text-[10px]" style={{ color: 'var(--subtle)' }}>{s?.count ?? 0} tx · USDC</p>
                </li>
              )
            })}
          </ul>
          {!compact && (
            <figure className="mt-4" aria-label="USDC in and out over the last 7 days">
              <div className="flex h-24 items-end gap-1.5">
                {stats.days.map((d) => {
                  const h = (v: bigint) => (stats.max === 0n ? 0 : Math.max(Number((v * 100n) / stats.max), v > 0n ? 4 : 0))
                  return (
                    <div key={d.day} className="flex h-full flex-1 items-end justify-center gap-0.5" title={`In ${fmtExact(d.inflow, 6)} / Out ${fmtExact(d.outflow, 6)} USDC`}>
                      <span className="w-2 rounded-t transition-[height] duration-300" style={{ height: `${h(d.inflow)}%`, background: 'var(--success)' }} />
                      <span className="w-2 rounded-t transition-[height] duration-300" style={{ height: `${h(d.outflow)}%`, background: 'var(--accent-hover)' }} />
                    </div>
                  )
                })}
              </div>
              <div className="mt-1 flex gap-1.5 text-center text-[10px]" style={{ color: 'var(--subtle)' }}>
                {stats.days.map((d) => (
                  <span key={d.day} className="flex-1">{new Date(d.day * DAY * 1000).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' })}</span>
                ))}
              </div>
              <figcaption className="mt-2 flex items-center gap-3 text-[11px]" style={{ color: 'var(--muted)' }}>
                <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: 'var(--success)' }} /> In</span>
                <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: 'var(--accent-hover)' }} /> Out</span>
                {stats.undated > 0 && <span>{stats.undated} without a timestamp yet are left out of the chart</span>}
              </figcaption>
            </figure>
          )}
        </>
      )}
    </section>
  )
}
