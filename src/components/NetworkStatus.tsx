import type { VaultNetwork } from '@/vaultflow/network'
import { useWalletGuard } from '@/hooks/useWalletGuard'
import { getChain } from '@/onchain-facts'
import { glass } from './ui'

/** Always-visible chip: which network the app targets and whether the wallet matches it. */
export function NetworkStatus({ network }: { network: VaultNetwork }) {
  const guard = useWalletGuard(network)
  let color = 'var(--subtle)'
  let text = 'Wallet not connected'
  if (guard.isConnected) {
    if (guard.wrongChain) {
      color = 'var(--danger)'
      text = `Wallet on ${getChain(guard.walletChainId ?? 0)?.name ?? `chain ${guard.walletChainId}`}`
    } else {
      color = 'var(--success)'
      text = 'Wallet on correct network'
    }
  }
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl px-3 py-2 text-xs" style={glass.pill} role="status">
      <span className="flex items-center gap-2 font-semibold">
        <span className="size-2 rounded-full" style={{ background: network.isMainnet ? 'var(--accent-hover)' : 'var(--warn)' }} aria-hidden />
        {network.name}
        <span className="mono font-normal" style={{ color: 'var(--muted)' }}>
          chain {network.chainId}
        </span>
      </span>
      <span className="flex items-center gap-1.5" style={{ color }}>
        <span className="size-1.5 rounded-full" style={{ background: color }} aria-hidden />
        {text}
      </span>
    </div>
  )
}
