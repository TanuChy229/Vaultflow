import { CheckCircle2, ExternalLink, Loader2, RefreshCw, XCircle } from 'lucide-react'
import { useState } from 'react'
import { isAddress } from 'viem'
import { useUnified } from '@/circle/useUnified'
import type { VaultNetwork } from '@/vaultflow/network'
import { glass, gradients } from '../ui'
import { CircleBadge } from './CircleBadge'

const field = 'mt-1 w-full rounded-xl bg-transparent px-3 py-3 text-base outline-none sm:text-sm'

export function UnifiedBalanceCard({ network }: { network: VaultNetwork }) {
  const u = useUnified(network.isMainnet)
  const [mode, setMode] = useState<'deposit' | 'spend'>('deposit')
  const [chain, setChain] = useState<string>()
  const [amount, setAmount] = useState('')
  const [recipient, setRecipient] = useState('')

  const sel = u.chains.find((c) => c.id === chain) ?? u.chains[0]
  const amountOk = /^\d*\.?\d+$/.test(amount) && Number(amount) > 0
  const working = u.op.phase === 'working'
  let blocked: string | undefined
  if (!u.address) blocked = 'Connect your wallet'
  else if (!amountOk) blocked = 'Enter an amount'
  else if (mode === 'spend' && recipient && !isAddress(recipient)) blocked = 'Recipient is not valid'

  const submit = () => (mode === 'deposit' ? void u.deposit(sel.id, amount) : void u.spend(sel.id, amount, recipient))

  return (
    <section className="rounded-[28px] p-5" style={glass.card} aria-labelledby="gateway-title">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id="gateway-title" className="display text-lg font-bold">Unified balance</h2>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>Circle Gateway: one USDC balance across chains</p>
        </div>
        <CircleBadge label="Gateway" />
      </div>

      <div className="mt-4 rounded-2xl p-4" style={glass.inner} aria-live="polite">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: 'var(--muted)' }}>Gateway balance</p>
          <button type="button" onClick={() => void u.balances.refetch()} disabled={!u.address || u.balances.isFetching} aria-label="Refresh unified balance" className="flex size-9 items-center justify-center rounded-full hover:bg-[var(--surface-3)] disabled:opacity-40">
            <RefreshCw className={`size-3.5 ${u.balances.isFetching ? 'animate-spin' : ''}`} aria-hidden />
          </button>
        </div>
        {!u.address ? (
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>Connect your wallet to read your unified balance.</p>
        ) : u.balances.isPending ? (
          <p className="mt-1 flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}><Loader2 className="size-4 animate-spin" aria-hidden /> Reading from Circle Gateway…</p>
        ) : u.balances.isError ? (
          <p className="mt-1 text-sm" style={{ color: 'var(--danger)' }}>Could not read the unified balance. Try Refresh.</p>
        ) : (
          <>
            <p className="display mt-1 text-3xl font-semibold tabular-nums">{u.balances.data.total} <span className="text-base font-medium" style={{ color: 'var(--muted)' }}>USDC</span></p>
            {u.balances.data.chains.length === 0 ? (
              <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>Nothing deposited yet on {network.isMainnet ? 'mainnet' : 'testnet'} chains.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-xs tabular-nums">
                {u.balances.data.chains.map((c) => <li key={c.chain} className="flex justify-between"><span style={{ color: 'var(--muted)' }}>{c.chain.replace(/_/g, ' ')}</span><span>{c.amount} USDC</span></li>)}
              </ul>
            )}
          </>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-1 rounded-2xl p-1" style={glass.pill} role="radiogroup" aria-label="Unified balance action">
        {(['deposit', 'spend'] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} disabled={working} className="min-h-10 rounded-xl text-xs font-semibold capitalize" style={mode === m ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : { color: 'var(--muted)' }}>{m}</button>
        ))}
      </div>

      <label className="mt-3 block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
        {mode === 'deposit' ? 'Deposit from' : 'Spend to'}
        <select value={sel.id} onChange={(e) => setChain(e.target.value)} disabled={working} className={field} style={glass.inner}>
          {u.chains.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <label className="mt-3 block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
        Amount (USDC)
        <input inputMode="decimal" value={amount} onChange={(e) => /^\d*\.?\d*$/.test(e.target.value) && setAmount(e.target.value)} placeholder="0.00" disabled={working} className={`${field} display text-2xl font-semibold tabular-nums`} style={glass.inner} />
      </label>
      {mode === 'spend' && (
        <label className="mt-3 block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          Recipient (optional, defaults to your wallet)
          <input value={recipient} onChange={(e) => setRecipient(e.target.value.trim())} placeholder="0x…" spellCheck={false} disabled={working} className={`${field} mono`} style={glass.inner} />
        </label>
      )}
      <p className="mt-2 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
        {mode === 'deposit' ? 'Adds USDC from your wallet on the chosen chain to your Gateway balance.' : 'Mints USDC on the chosen chain from your Gateway balance. Circle forwards the mint, so no gas is needed there.'}
      </p>

      {u.op.phase !== 'idle' && (
        <div className="mt-3 rounded-2xl p-3 text-xs" style={glass.inner} role="status">
          <p className="flex items-center gap-2 font-semibold">
            {u.op.phase === 'working' && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
            {u.op.phase === 'done' && <CheckCircle2 className="size-4" style={{ color: 'var(--success)' }} aria-hidden />}
            {u.op.phase === 'failed' && <XCircle className="size-4" style={{ color: 'var(--danger)' }} aria-hidden />}
            {u.op.phase === 'failed' ? 'Did not complete' : u.op.label}
          </p>
          {u.op.error && <p className="mt-1" style={{ color: 'var(--danger)' }}>{u.op.error}</p>}
          {u.op.explorerUrl && <a href={u.op.explorerUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1" style={{ color: 'var(--accent-hover)' }}>View transaction <ExternalLink className="size-3" aria-hidden /></a>}
        </div>
      )}

      <button type="button" onClick={submit} disabled={Boolean(blocked) || working} className="mt-4 min-h-12 w-full rounded-2xl text-sm font-semibold capitalize transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-40" style={{ background: gradients.brand, color: 'var(--accent-ink)' }}>
        {blocked ?? (working ? 'Working…' : mode)}
      </button>
    </section>
  )
}
