import { ExternalLink, LogOut, ShieldCheck } from 'lucide-react'
import { useDisconnect } from 'wagmi'
import { useWalletGuard } from '@/hooks/useWalletGuard'
import { buildAddressExplorerUrl, getChain } from '@/onchain-facts'
import { shortAddress } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { Avatar } from './Avatar'
import { CopyAddress } from './CopyAddress'
import { glass, shadows } from './ui'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 text-sm" style={{ borderTop: '1px solid var(--border)' }}>
      <dt style={{ color: 'var(--muted)' }}>{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  )
}

/** Connected wallet profile: avatar, address, network, and live connection status. */
export function ProfileCard({ network }: { network: VaultNetwork }) {
  const guard = useWalletGuard(network)
  const { disconnect } = useDisconnect()
  const walletChain = guard.walletChainId ? (getChain(guard.walletChainId)?.name ?? `Chain ${guard.walletChainId}`) : undefined

  if (!guard.isConnected || !guard.address) {
    return (
      <section className="rounded-3xl p-6 text-center" style={{ ...glass.card, boxShadow: shadows.card }}>
        <div className="mx-auto mb-3 flex size-20 items-center justify-center rounded-full" style={{ background: 'var(--surface-2)' }}>
          <ShieldCheck className="size-8" style={{ color: 'var(--accent)' }} aria-hidden />
        </div>
        <h2 className="display text-lg font-bold">No wallet connected</h2>
        <p className="mt-1 text-sm text-pretty" style={{ color: 'var(--muted)' }}>
          Use Connect at the top of the screen. VaultFlow never asks for your private key or seed phrase.
        </p>
      </section>
    )
  }

  return (
    <section className="overflow-hidden rounded-3xl" style={{ ...glass.card, boxShadow: shadows.card }} aria-label="Wallet profile">
      <div className="h-16" style={{ background: 'linear-gradient(135deg, var(--accent-soft) 0%, transparent 100%)' }} aria-hidden />
      <div className="-mt-9 px-5 pb-5">
        <Avatar address={guard.address} size={72} ring />
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="mono text-base font-medium" style={{ color: 'var(--ink)' }}>
              {shortAddress(guard.address)}
            </p>
            <p className="mono mt-0.5 break-all text-[11px]" style={{ color: 'var(--subtle)' }}>
              {guard.address}
            </p>
          </div>
          <CopyAddress address={guard.address} />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--ink)' }}>
            <span className="size-1.5 rounded-full" style={{ background: network.isMainnet ? 'var(--accent-hover)' : 'var(--warn)' }} aria-hidden />
            {network.name} · {network.chainId}
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
            style={guard.wrongChain ? { background: 'color-mix(in srgb, var(--danger) 12%, transparent)', color: 'var(--danger)' } : { background: 'color-mix(in srgb, var(--success) 12%, transparent)', color: 'var(--success)' }}
          >
            <span className="size-1.5 rounded-full" style={{ background: guard.wrongChain ? 'var(--danger)' : 'var(--success)' }} aria-hidden />
            {guard.wrongChain ? 'Wrong network' : 'Connected'}
          </span>
        </div>

        <dl className="mt-4">
          <Field label="Wallet is on">{walletChain ?? 'Unknown'}</Field>
          <Field label="App is showing">{network.name}</Field>
        </dl>

        {guard.wrongChain && (
          <button type="button" onClick={guard.switchToTarget} disabled={guard.isSwitching} className="mt-3 min-h-11 w-full rounded-2xl text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-60" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>
            {guard.isSwitching ? 'Switching…' : `Switch wallet to ${network.name}`}
          </button>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <a
            href={buildAddressExplorerUrl(network.chainId, guard.address)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold transition-all hover:bg-[var(--surface-3)] active:scale-[0.98]"
            style={glass.pill}
          >
            Explorer <ExternalLink className="size-3.5" aria-hidden />
          </a>
          <button
            type="button"
            onClick={() => disconnect()}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold transition-all hover:bg-[var(--surface-3)] active:scale-[0.98]"
            style={{ ...glass.pill, color: 'var(--danger)' }}
          >
            <LogOut className="size-4" aria-hidden /> Disconnect
          </button>
        </div>
      </div>
    </section>
  )
}
