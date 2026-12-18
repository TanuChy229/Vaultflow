import { ArrowLeftRight, CheckCircle2, ExternalLink, Loader2, ShieldAlert, XCircle } from 'lucide-react'
import { useCctp, type Speed } from '@/circle/useCctp'
import type { VaultNetwork } from '@/vaultflow/network'
import { glass, gradients } from '../ui'
import { CircleBadge } from './CircleBadge'

const field = 'mt-1 w-full rounded-xl bg-transparent px-3 py-3 text-base outline-none sm:text-sm'

export function CctpTransfer({ network }: { network: VaultNetwork }) {
  const t = useCctp(network.isMainnet)
  const working = t.run.phase === 'working'
  const swap = () => {
    t.setFrom(t.to.id)
    t.setTo(t.from.id)
  }

  return (
    <section className="rounded-[28px] p-5" style={glass.card} aria-labelledby="cctp-title">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id="cctp-title" className="display text-lg font-bold">
            Cross-chain USDC
          </h2>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            Circle CCTP V2: burn on one chain, mint on another
          </p>
        </div>
        <CircleBadge label="CCTP V2" />
      </div>

      {network.isMainnet && (
        <p className="mt-3 flex items-start gap-2 rounded-xl p-3 text-xs text-pretty" style={{ background: 'color-mix(in srgb, var(--warn) 12%, transparent)', color: 'var(--ink-2)' }} role="note">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--warn)' }} aria-hidden />
          Mainnet moves real USDC and cannot be undone. Check the chains, amount and recipient before you press Transfer.
        </p>
      )}

      <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <label className="block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          From
          <select value={t.from.id} onChange={(e) => t.setFrom(e.target.value)} disabled={working} className={field} style={glass.inner}>
            {t.chains.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={swap} disabled={working} aria-label="Swap chains" className="mb-1 flex size-11 items-center justify-center rounded-full transition-colors hover:bg-[var(--surface-3)]" style={glass.pill}>
          <ArrowLeftRight className="size-4" aria-hidden />
        </button>
        <label className="block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          To
          <select value={t.to.id} onChange={(e) => t.setTo(e.target.value)} disabled={working} className={field} style={glass.inner}>
            {t.chains.filter((c) => c.id !== t.from.id).map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </label>
      </div>

      <label className="mt-3 block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
        Amount (USDC)
        <input inputMode="decimal" value={t.amount} onChange={(e) => /^\d*\.?\d*$/.test(e.target.value) && t.setAmount(e.target.value)} placeholder="0.00" disabled={working} className={`${field} display text-2xl font-semibold tabular-nums`} style={glass.inner} />
      </label>
      <label className="mt-3 block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
        Recipient on {t.to.label} (optional, defaults to your wallet)
        <input value={t.recipient} onChange={(e) => t.setRecipient(e.target.value.trim())} placeholder="0x…" spellCheck={false} disabled={working} className={`${field} mono`} style={glass.inner} />
      </label>

      <div className="mt-3 grid grid-cols-2 gap-1 rounded-2xl p-1" style={glass.pill} role="radiogroup" aria-label="Transfer speed">
        {(['FAST', 'SLOW'] as Speed[]).map((s) => (
          <button key={s} type="button" role="radio" aria-checked={t.speed === s} onClick={() => t.setSpeed(s)} disabled={working} className="min-h-10 rounded-xl text-xs font-semibold transition-colors" style={t.speed === s ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : { color: 'var(--muted)' }}>
            {s === 'FAST' ? 'Fast (seconds)' : 'Standard (about 15 min)'}
          </button>
        ))}
      </div>

      <div className="mt-3 rounded-2xl p-3 text-xs" style={glass.inner} aria-live="polite">
        {t.quote.loading ? (
          <p className="flex items-center gap-2" style={{ color: 'var(--muted)' }}><Loader2 className="size-3.5 animate-spin" aria-hidden /> Getting a quote from Circle…</p>
        ) : t.quote.error ? (
          <p style={{ color: 'var(--danger)' }}>Could not get a quote: {t.quote.error}</p>
        ) : t.quote.data ? (
          <ul className="space-y-1 tabular-nums">
            {t.quote.data.fees.map((f) => <li key={f.type} className="flex justify-between"><span>{f.type} fee</span><span>{f.amount} {f.token}</span></li>)}
            {t.quote.data.gas.map((g) => <li key={g.name} className="flex justify-between"><span>Network gas ({g.name})</span><span>{g.fee} {g.token}</span></li>)}
            {t.quote.data.fees.length + t.quote.data.gas.length === 0 && <li style={{ color: 'var(--muted)' }}>Circle returned no fee items for this route.</li>}
          </ul>
        ) : (
          <p style={{ color: 'var(--muted)' }}>Press Get quote to see the fees before you transfer.</p>
        )}
      </div>

      {t.run.phase !== 'idle' && (
        <div className="mt-3 rounded-2xl p-3 text-xs" style={glass.inner} role="status">
          <p className="flex items-center gap-2 font-semibold">
            {t.run.phase === 'working' && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
            {t.run.phase === 'done' && <CheckCircle2 className="size-4" style={{ color: 'var(--success)' }} aria-hidden />}
            {t.run.phase === 'failed' && <XCircle className="size-4" style={{ color: 'var(--danger)' }} aria-hidden />}
            {t.run.phase === 'working' ? `In progress: ${t.run.live ?? ''}` : t.run.phase === 'done' ? 'Transfer complete' : 'Transfer not finished'}
          </p>
          {t.run.error && <p className="mt-1 text-pretty" style={{ color: 'var(--danger)' }}>{t.run.error}</p>}
          <ul className="mt-2 space-y-1">
            {t.run.steps.map((s) => (
              <li key={s.name} className="flex items-center justify-between gap-2">
                <span>{s.name} <span style={{ color: s.state === 'success' ? 'var(--success)' : 'var(--muted)' }}>({s.state})</span></span>
                {s.explorerUrl && <a href={s.explorerUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1" style={{ color: 'var(--accent-hover)' }}>Explorer <ExternalLink className="size-3" aria-hidden /></a>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => void t.estimate()} disabled={Boolean(t.blocked) || working || t.quote.loading} className="min-h-12 rounded-2xl text-sm font-semibold transition-all hover:bg-[var(--surface-3)] active:scale-[0.98] disabled:opacity-40" style={glass.pill}>
          Get quote
        </button>
        <button type="button" onClick={() => void t.start()} disabled={Boolean(t.blocked) || working} className="min-h-12 rounded-2xl text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-40" style={{ background: gradients.brand, color: 'var(--accent-ink)' }}>
          {t.blocked ?? (working ? 'Working…' : 'Transfer')}
        </button>
      </div>
      {t.run.phase === 'failed' && t.run.steps.length > 0 && (
        <button type="button" onClick={() => void t.retry()} className="mt-2 min-h-11 w-full rounded-2xl text-sm font-semibold" style={glass.pill}>Resume from the failed step</button>
      )}
      {t.run.phase !== 'idle' && !working && (
        <button type="button" onClick={t.reset} className="mt-2 min-h-11 w-full text-xs font-semibold" style={{ color: 'var(--muted)' }}>Start a new transfer</button>
      )}
    </section>
  )
}
