import { ArrowDownLeft, ArrowUpRight, CheckCircle2, ExternalLink, History, Landmark, Loader2, PiggyBank, RefreshCw, Repeat, XCircle } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { buildTxExplorerUrl } from '@/onchain-facts'
import type { HistoryView } from '@/hooks/useEngine'
import { useSessionTxs, type SessionTx } from '@/hooks/sessionTxs'
import type { Activity, ActivityKind } from '@/history/types'
import { fmtDateTime, fmtExact, shortAddress, timeAgo } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { glass } from './ui'

const META: Record<ActivityKind, { label: string; sign: '+' | '-'; icon: ReactNode }> = {
  send: { label: 'Sent', sign: '-', icon: <ArrowUpRight className="size-4" /> },
  receive: { label: 'Received', sign: '+', icon: <ArrowDownLeft className="size-4" /> },
  deposit: { label: 'Deposited to vault', sign: '-', icon: <PiggyBank className="size-4" /> },
  withdraw: { label: 'Withdrawn from vault', sign: '+', icon: <Landmark className="size-4" /> },
  'vault-send': { label: 'Sent in vault', sign: '-', icon: <Repeat className="size-4" /> },
  'vault-receive': { label: 'Received in vault', sign: '+', icon: <Repeat className="size-4" /> },
}

function StatusChip({ status }: { status: 'success' | 'pending' | 'failed' }) {
  const styles = {
    success: { bg: 'color-mix(in srgb, var(--success) 14%, transparent)', fg: 'var(--success)', text: 'Success' },
    pending: { bg: 'color-mix(in srgb, var(--warn) 14%, transparent)', fg: 'var(--warn)', text: 'Pending' },
    failed: { bg: 'color-mix(in srgb, var(--danger) 14%, transparent)', fg: 'var(--danger)', text: 'Failed' },
  }[status]
  return (
    <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: styles.bg, color: styles.fg }}>
      {styles.text}
    </span>
  )
}

function railLabel(item: Activity): string {
  if (item.kind === 'send' || item.kind === 'receive') {
    return item.rail === 'erc20' ? 'USDC · ERC-20' : item.rail === 'native' ? 'USDC · native' : 'USDC'
  }
  return 'USDC'
}

export function Row({ item, network }: { item: Activity; network: VaultNetwork }) {
  const meta = META[item.kind]
  const incoming = meta.sign === '+'
  return (
    <li>
      <a
        href={buildTxExplorerUrl(network.chainId, item.hash)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-16 items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-[var(--surface-3)]"
      >
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-full"
          style={{ background: incoming ? 'color-mix(in srgb, var(--success) 14%, transparent)' : 'var(--surface-2)', color: incoming ? 'var(--success)' : 'var(--ink)' }}
        >
          {meta.icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold">{meta.label}</span>
            <StatusChip status={item.status} />
          </span>
          <span className="block truncate text-xs" style={{ color: 'var(--subtle)' }}>
            {item.counterparty ? `${incoming ? 'from' : 'to'} ${shortAddress(item.counterparty)}` : 'Your vault'}
            {item.memo ? ` · "${item.memo}"` : ''}
          </span>
          <span className="block truncate text-[11px]" style={{ color: 'var(--subtle)' }}>
            {item.timestamp ? `${fmtDateTime(item.timestamp)} (${timeAgo(item.timestamp)})` : `Block ${item.blockNumber.toString()}`} ·{' '}
            <span className="mono">{shortAddress(item.hash)}</span>
          </span>
        </span>
        <span className="text-right">
          <span className="block text-sm font-semibold tabular-nums" style={{ color: incoming ? 'var(--success)' : 'var(--ink)' }}>
            {meta.sign}
            {fmtExact(item.amount, item.decimals)}
          </span>
          <span className="block text-[10px]" style={{ color: 'var(--subtle)' }}>
            {railLabel(item)}
          </span>
          <ExternalLink className="ml-auto mt-0.5 size-3" style={{ color: 'var(--subtle)' }} aria-label="View on explorer" />
        </span>
      </a>
    </li>
  )
}

function SessionRow({ tx, network }: { tx: SessionTx; network: VaultNetwork }) {
  const icon =
    tx.status === 'pending' ? (
      <Loader2 className="size-4 animate-spin" />
    ) : tx.status === 'confirmed' ? (
      <CheckCircle2 className="size-4" style={{ color: 'var(--success)' }} />
    ) : (
      <XCircle className="size-4" style={{ color: 'var(--danger)' }} />
    )
  return (
    <li>
      <a
        href={buildTxExplorerUrl(network.chainId, tx.hash)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-16 items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-[var(--surface-3)]"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--surface-2)' }}>
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold">{tx.label}</span>
            <StatusChip status={tx.status === 'confirmed' ? 'success' : tx.status} />
          </span>
          <span className="block truncate text-[11px]" style={{ color: 'var(--subtle)' }}>
            {fmtDateTime(Math.floor(tx.submittedAt / 1000))} · <span className="mono">{shortAddress(tx.hash)}</span>
          </span>
        </span>
        {tx.amount !== undefined && <span className="text-sm font-semibold tabular-nums">{fmtExact(tx.amount, network.usdcDecimals)}</span>}
      </a>
    </li>
  )
}

interface SectionProps {
  title: string
  view: HistoryView<Activity>
  network: VaultNetwork
  connected: boolean
  /** Shown instead of a search when the source does not exist, e.g. "Vault not deployed". */
  unavailable?: string
  extraRows?: ReactNode
  emptyText: string
}

function Section({ title, view, network, connected, unavailable, extraRows, emptyText }: SectionProps) {
  let body: ReactNode
  if (unavailable) {
    body = (
      <p className="px-1 py-4 text-center text-sm font-semibold" style={{ color: 'var(--warn)' }}>
        {unavailable}
      </p>
    )
  } else if (!connected) {
    body = (
      <p className="px-1 py-4 text-center text-sm" style={{ color: 'var(--muted)' }}>
        Connect your wallet on {network.name} to load this history.
      </p>
    )
  } else if (view.items.length === 0 && view.phase === 'error') {
    body = (
      <div className="px-1 py-4 text-center" role="alert">
        <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>
          Temporary error: history could not be loaded.
        </p>
        <p className="mt-1 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
          {view.error} This is not the same as having no transactions.
        </p>
        <button type="button" onClick={view.refresh} disabled={view.busy} className="mt-2 min-h-10 rounded-full px-4 text-xs font-semibold disabled:opacity-50" style={glass.pill}>
          Try again
        </button>
      </div>
    )
  } else if (view.items.length === 0 && view.phase !== 'ready') {
    body = (
      <p className="flex items-center justify-center gap-2 px-1 py-4 text-center text-sm" style={{ color: 'var(--muted)' }}>
        <Loader2 className="size-4 animate-spin" /> Searching the chain…
      </p>
    )
  } else if (view.items.length === 0 && !extraRows) {
    body = (
      <p className="px-1 py-4 text-center text-sm text-pretty" style={{ color: 'var(--muted)' }}>
        {emptyText}
      </p>
    )
  } else {
    body = (
      <ul className="space-y-0.5">
        {extraRows}
        {view.items.map((item) => (
          <Row key={item.id} item={item} network={network} />
        ))}
      </ul>
    )
  }

  const showFooter = !unavailable && connected && view.searchedFrom !== undefined
  return (
    <div className="mt-2 first:mt-0">
      <h3 className="px-1 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--subtle)' }}>
        {title}
      </h3>
      {body}
      {!unavailable && connected && view.phase === 'error' && view.items.length > 0 && (
        <p className="mt-1 px-1 text-xs" style={{ color: 'var(--danger)' }} role="alert">
          {view.error} Showing the last successful results.
        </p>
      )}
      {showFooter && (
        <div className="mt-1 flex items-center justify-between gap-2 px-1">
          <p className="text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>
            Searched blocks {view.searchedFrom?.toString()} to {view.head?.toString()}
            {view.reachedStart ? ' (everything since deployment).' : '.'}
          </p>
          {!view.reachedStart && (
            <button type="button" onClick={view.loadOlder} disabled={view.busy} className="min-h-9 shrink-0 rounded-full px-3 text-[11px] font-semibold disabled:opacity-50" style={glass.pill}>
              Load older
            </button>
          )}
        </div>
      )}
    </div>
  )
}

interface Props {
  wallet: HistoryView<Activity>
  vault: HistoryView<Activity>
  network: VaultNetwork
  connected: boolean
}

export function ActivityList({ wallet, vault, network, connected }: Props) {
  const session = useSessionTxs()
  const walletHashes = new Set(wallet.items.map((i) => i.hash))
  const vaultHashes = new Set(vault.items.map((i) => i.hash))
  // This session's pending or failed attempts (never in event logs), plus fresh confirmations not yet indexed.
  const sessionRows = session.filter((t) => t.chainId === network.chainId && !walletHashes.has(t.hash) && !vaultHashes.has(t.hash))
  const confirmedCount = session.filter((t) => t.status === 'confirmed').length
  const { refresh: refreshWallet } = wallet
  const { refresh: refreshVault } = vault
  // Re-read history as soon as one of this session's transactions is confirmed.
  useEffect(() => {
    if (confirmedCount > 0) {
      refreshWallet()
      refreshVault()
    }
  }, [confirmedCount, refreshWallet, refreshVault])

  const busy = wallet.busy || vault.busy
  const refreshAll = () => {
    wallet.refresh()
    if (network.vault) vault.refresh()
  }

  return (
    <section className="rounded-3xl p-4" style={glass.card} aria-labelledby="activity-title">
      <div className="mb-1 flex items-center justify-between px-1">
        <h2 id="activity-title" className="display flex items-center gap-2 text-base font-bold">
          <History className="size-4" aria-hidden /> Activity
        </h2>
        <button
          type="button"
          onClick={refreshAll}
          disabled={busy || !connected}
          className="flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold disabled:opacity-50"
          style={glass.pill}
          aria-label="Refresh history"
        >
          <RefreshCw className={`size-3.5 ${busy ? 'animate-spin' : ''}`} /> {busy ? 'Searching…' : 'Refresh history'}
        </button>
      </div>

      <Section
        title="Wallet transfers"
        view={wallet}
        network={network}
        connected={connected}
        emptyText="No transactions found in the blocks searched. Use Load older to search further back."
        extraRows={sessionRows.map((tx) => (
          <SessionRow key={tx.hash} tx={tx} network={network} />
        ))}
      />
      <Section
        title="Vault activity"
        view={vault}
        network={network}
        connected={connected}
        unavailable={network.vault ? undefined : 'Vault not deployed'}
        emptyText="No vault deposits or withdrawals found."
      />

      <p className="mt-3 px-1 text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>
        Read directly from {network.name} logs. Failed transactions leave no logs, so they only appear here during the session that sent them.
      </p>
    </section>
  )
}
