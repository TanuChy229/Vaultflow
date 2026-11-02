import { ConnectKitButton } from 'connectkit'
import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import type { VaultNetwork } from '@/vaultflow/network'
import { useWalletGuard } from '@/hooks/useWalletGuard'
import { primaryButton } from './ui'

interface Props {
  network: VaultNetwork
  label: string
  onClick: () => void
  /** Reason the action cannot run yet (shown instead of the label). */
  blocked?: string
  busy?: boolean
  busyLabel?: ReactNode
}

/** The single primary action: connect, switch network, then act, with honest loading states. */
export function TxButton({ network, label, onClick, blocked, busy, busyLabel }: Props) {
  const guard = useWalletGuard(network)
  const style = { background: 'var(--accent)' }

  if (!guard.isConnected) {
    return (
      <ConnectKitButton.Custom>
        {({ show, isConnecting }) => (
          <button type="button" onClick={show} className={primaryButton} style={style} disabled={isConnecting}>
            {isConnecting ? 'Connecting…' : 'Connect wallet'}
          </button>
        )}
      </ConnectKitButton.Custom>
    )
  }
  if (guard.wrongChain) {
    return (
      <button type="button" onClick={guard.switchToTarget} disabled={guard.isSwitching} className={primaryButton} style={style}>
        {guard.isSwitching ? 'Switching…' : `Switch to ${network.name}`}
      </button>
    )
  }
  return (
    <button type="button" onClick={onClick} disabled={busy || Boolean(blocked)} className={primaryButton} style={style}>
      {busy ? (
        <span className="flex items-center justify-center gap-2">
          <Loader2 className="size-4 animate-spin" /> {busyLabel ?? 'Working…'}
        </span>
      ) : (
        (blocked ?? label)
      )}
    </button>
  )
}
