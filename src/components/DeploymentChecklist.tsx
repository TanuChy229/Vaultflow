import { Check, Circle, Loader2, X } from 'lucide-react'
import type { VaultNetwork } from '@/vaultflow/network'

type StepState = 'done' | 'todo' | 'checking' | 'failed'

function Icon({ state }: { state: StepState }) {
  if (state === 'done') return <Check className="size-3.5" style={{ color: 'var(--success)' }} aria-label="Done" />
  if (state === 'checking') return <Loader2 className="size-3.5 animate-spin" aria-label="Checking" />
  if (state === 'failed') return <X className="size-3.5" style={{ color: 'var(--danger)' }} aria-label="Failed" />
  return <Circle className="size-3.5" style={{ color: 'var(--subtle)' }} aria-label="Not done" />
}

/** The vault is only live when every onchain step is proven. Anything else lists what is still missing. */
export function DeploymentChecklist({ network }: { network: VaultNetwork }) {
  const configured = Boolean(network.configuredVault)
  const verifyState: StepState = network.vaultStatus === 'verified' ? 'done' : network.vaultStatus === 'checking' ? 'checking' : network.vaultStatus === 'failed' ? 'failed' : 'todo'
  const steps: { label: string; state: StepState; note?: string }[] = [
    { label: 'Contract written, tested (112 tests) and deployed on Arc Testnet', state: 'done' },
    ...(network.isMainnet
      ? [
          { label: 'Independent security audit', state: 'todo' as const, note: 'Your step, outside Arc Studio' },
          { label: 'Deploy from your own wallet and approve the transaction', state: configured ? ('done' as const) : ('todo' as const), note: configured ? undefined : 'Needs USDC for gas' },
        ]
      : []),
    { label: 'Address saved in the app configuration', state: configured ? 'done' : 'todo' },
    { label: 'Onchain check: code, token and functions verified', state: verifyState, note: network.vaultStatus === 'failed' ? network.depositsOffReason : undefined },
    ...(network.isMainnet ? [{ label: 'Mainnet deposits enabled by you', state: network.depositsEnabled ? ('done' as const) : ('todo' as const) }] : []),
  ]
  return (
    <div className="px-1 py-2">
      <p className="mb-2 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
        Vault not live on {network.name}. {network.depositsOffReason} Remaining steps:
      </p>
      <ol className="space-y-1.5">
        {steps.map((step) => (
          <li key={step.label} className="flex items-start gap-2 text-xs">
            <span className="mt-0.5 shrink-0">
              <Icon state={step.state} />
            </span>
            <span className="text-pretty">
              {step.label}
              {step.note ? <span style={{ color: 'var(--subtle)' }}> ({step.note})</span> : null}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>
        Full commands are in docs/mainnet-deployment.md. Send and Receive do not need the vault.
      </p>
    </div>
  )
}
