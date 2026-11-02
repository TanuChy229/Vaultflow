import { CheckCircle2, ExternalLink, Loader2, XCircle } from 'lucide-react'
import { buildTxExplorerUrl } from '@/onchain-facts'
import type { TxState } from '@/hooks/useTxFlow'
import { glass } from './ui'

export function TxStatus({ state, chainId }: { state: TxState; chainId: number }) {
  if (state.phase === 'idle') return null
  const link = state.hash ? (
    <a
      href={buildTxExplorerUrl(chainId, state.hash)}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold"
      style={{ color: 'var(--accent-hover)' }}
    >
      View on explorer <ExternalLink className="size-3" />
    </a>
  ) : null

  return (
    <div className="rounded-2xl p-4" style={glass.inner} role="status" aria-live="polite">
      {state.phase === 'wallet' && (
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Loader2 className="size-4 animate-spin" /> Confirm {state.step ? `"${state.step}" ` : ''}in your wallet
        </p>
      )}
      {state.phase === 'confirming' && (
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Loader2 className="size-4 animate-spin" /> Waiting for confirmation{state.step ? `: ${state.step}` : ''}
          </p>
          {link}
        </div>
      )}
      {state.phase === 'success' && (
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--success)' }}>
            <CheckCircle2 className="size-4" /> Confirmed onchain
          </p>
          {link}
        </div>
      )}
      {state.phase === 'error' && (
        <div>
          <p className="flex items-start gap-2 text-sm font-semibold" style={{ color: 'var(--danger)' }}>
            <XCircle className="mt-0.5 size-4 shrink-0" /> {state.error}
          </p>
          {link}
        </div>
      )}
    </div>
  )
}
