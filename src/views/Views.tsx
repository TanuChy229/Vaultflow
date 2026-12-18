import { useState } from 'react'
import { ActionSheet } from '@/components/ActionSheet'
import { actionLocks } from '@/components/ActionBar'
import { ContractCard } from '@/components/ContractCard'
import { ReceivePanel } from '@/components/ReceivePanel'
import { SendSheet } from '@/components/SendSheet'
import { VaultPanel } from '@/components/VaultPanel'
import { glass } from '@/components/ui'
import type { VaultData } from '@/hooks/useVaultData'
import type { VaultNetwork } from '@/vaultflow/network'

const Card = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <section className="rounded-[28px] p-5" style={glass.card}>
    <h2 className="display text-lg font-bold">{title}</h2>
    {hint && <p className="mb-3 text-xs" style={{ color: 'var(--muted)' }}>{hint}</p>}
    {children}
  </section>
)

/** USDC payment center: send, pay with a receipt, and receive. Uses the same panels as the quick actions. */
export function SendReceiveView({ network, data, prefill }: { network: VaultNetwork; data: VaultData; prefill: { to: string; amount: string } }) {
  return (
    <>
      <Card title="Send USDC" hint="Direct transfers, or pay with an onchain receipt and invoice ID">
        <SendSheet network={network} data={data} initialTo={prefill.to} initialAmount={prefill.amount} />
      </Card>
      <Card title="Receive USDC" hint="Share your address or a payment link">
        <ReceivePanel network={network} />
      </Card>
    </>
  )
}

/** Your VaultFlow vault: contract status plus deposit and withdraw. Locked states and reasons are unchanged. */
export function VaultView({ network, data, connected }: { network: VaultNetwork; data: VaultData; connected: boolean }) {
  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit')
  const locks = actionLocks(network, data, connected)
  const reason = locks[mode]
  return (
    <>
      <ContractCard network={network} data={data} />
      <Card title="Deposit and withdraw" hint="Move USDC between your wallet and the VaultFlow vault">
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-2xl p-1" style={glass.pill} role="radiogroup" aria-label="Vault action">
          {(['deposit', 'withdraw'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className="min-h-11 rounded-xl text-sm font-semibold capitalize" style={mode === m ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : { color: 'var(--muted)' }}>
              {m}
            </button>
          ))}
        </div>
        {reason && <p className="mb-3 rounded-xl p-3 text-xs text-pretty" style={{ background: 'color-mix(in srgb, var(--warn) 12%, transparent)', color: 'var(--ink-2)' }} role="status">{reason}</p>}
        <VaultPanel key={mode} mode={mode} network={network} data={data} />
      </Card>
    </>
  )
}

export { ActionSheet }
