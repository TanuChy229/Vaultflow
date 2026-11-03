import { useState } from 'react'
import { cn } from '@/lib/cn'
import type { VaultData } from '@/hooks/useVaultData'
import type { VaultNetwork } from '@/vaultflow/network'
import { PayPanel } from './PayPanel'
import { SendPanel } from './SendPanel'
import { glass } from './ui'

type Mode = 'send' | 'pay'

interface Props {
  network: VaultNetwork
  data: VaultData
  initialTo?: string
  initialAmount?: string
}

/** Send tab: a plain transfer, or a payment through the VaultFlowPay contract with invoice ID, memo and receipt. */
export function SendSheet({ network, data, initialTo, initialAmount }: Props) {
  const [mode, setMode] = useState<Mode>('send')
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-2xl p-1" style={glass.pill} role="radiogroup" aria-label="Payment type">
        {(['send', 'pay'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={cn('min-h-11 rounded-xl text-sm font-semibold transition-colors', mode === m ? 'text-[color:var(--ink)]' : 'text-[color:var(--muted)]')}
            style={mode === m ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : undefined}
          >
            {m === 'send' ? 'Send' : 'Pay with receipt'}
          </button>
        ))}
      </div>
      {mode === 'send' ? <SendPanel network={network} data={data} initialTo={initialTo} initialAmount={initialAmount} /> : <PayPanel network={network} data={data} initialTo={initialTo} initialAmount={initialAmount} />}
    </div>
  )
}
