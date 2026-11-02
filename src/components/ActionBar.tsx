import { ArrowDownToLine, Landmark, Lock, PiggyBank, Send, type LucideIcon } from 'lucide-react'
import type { VaultData } from '@/hooks/useVaultData'
import type { VaultNetwork } from '@/vaultflow/network'
import { cn } from '@/lib/cn'
import { gradients, shadows } from './ui'

export type Tab = 'send' | 'receive' | 'deposit' | 'withdraw'

interface Action {
  id: Tab
  label: string
  icon: LucideIcon
}

const ACTIONS: Action[] = [
  { id: 'send', label: 'Send', icon: Send },
  { id: 'receive', label: 'Receive', icon: ArrowDownToLine },
  { id: 'deposit', label: 'Deposit', icon: PiggyBank },
  { id: 'withdraw', label: 'Withdraw', icon: Landmark },
]

export type Locks = Record<'deposit' | 'withdraw', string | undefined>

/**
 * Why Deposit and Withdraw are unavailable (undefined = available). Both require the vault to have passed
 * the onchain check. Deposit also needs deposits enabled and not paused. Withdraw needs a vault balance,
 * and stays available while the vault is paused.
 */
export function actionLocks(network: VaultNetwork, data: VaultData, connected: boolean): Locks {
  const verified = network.vaultStatus === 'verified'
  let deposit: string | undefined
  let withdraw: string | undefined
  if (!verified) {
    deposit = withdraw = network.vaultStatus === 'checking' ? 'Verifying the vault contract onchain…' : `Vault not live on ${network.name}.`
  } else {
    if (!network.depositsEnabled) deposit = network.depositsOffReason ?? 'Deposits are off.'
    else if (data.paused === true) deposit = 'The vault is paused. Deposits are off; withdrawals still work.'
    if (!connected) withdraw = 'Connect your wallet to withdraw.'
    else if (data.vaultBalance === undefined) withdraw = 'Reading your vault balance…'
    else if (data.vaultBalance === 0n) withdraw = 'You have no vault balance to withdraw.'
  }
  return { deposit, withdraw }
}

const STYLE: Record<Tab, { gradient: string; shadow: string }> = {
  send: { gradient: gradients.send, shadow: shadows.send },
  receive: { gradient: gradients.receive, shadow: shadows.receive },
  deposit: { gradient: gradients.deposit, shadow: shadows.deposit },
  withdraw: { gradient: gradients.withdraw, shadow: shadows.withdraw },
}

interface Props {
  value: Tab
  onChange: (tab: Tab) => void
  locks: Locks
}

/** Four gradient actions. Locked ones are genuinely disabled, grey, and the reason is printed below. */
export function ActionBar({ value, onChange, locks }: Props) {
  const firstReason = locks.deposit ?? locks.withdraw
  return (
    <div>
      <div className="grid grid-cols-4 gap-2.5" role="tablist" aria-label="Actions">
        {ACTIONS.map(({ id, label, icon: Icon }) => {
          const lockReason = id === 'deposit' || id === 'withdraw' ? locks[id] : undefined
          const locked = lockReason !== undefined
          const active = value === id && !locked
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={locked}
              title={lockReason}
              onClick={() => onChange(id)}
              className={cn(
                'relative flex min-h-[88px] flex-col items-center justify-center gap-1.5 rounded-[20px] px-1 py-2.5 text-white transition-all duration-150',
                'hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 active:scale-[0.96]',
                'disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:brightness-100',
                active ? 'ring-2 ring-offset-2 ring-[#22d3ee]' : '',
              )}
              style={{ background: locked ? gradients.locked : STYLE[id].gradient, boxShadow: locked ? 'none' : STYLE[id].shadow }}
            >
              <span className="flex size-10 items-center justify-center rounded-full" style={{ background: 'rgba(255,255,255,0.2)' }}>
                {locked ? <Lock className="size-[18px]" aria-label="Locked" /> : <Icon className="size-5" aria-hidden />}
              </span>
              <span className="text-[13px] font-semibold leading-none">{label}</span>
            </button>
          )
        })}
      </div>
      {firstReason && (
        <p className="mt-3 flex items-start gap-2 rounded-2xl px-3 py-2.5 text-xs text-pretty" style={{ background: 'rgba(154,91,0,0.09)', color: 'var(--warn)' }} role="status">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            {locks.deposit && locks.withdraw && locks.deposit === locks.withdraw
              ? `Deposit and Withdraw are off. ${firstReason}`
              : [locks.deposit && `Deposit: ${locks.deposit}`, locks.withdraw && `Withdraw: ${locks.withdraw}`].filter(Boolean).join(' ')}
            {' '}Send and Receive are not affected.
          </span>
        </p>
      )}
    </div>
  )
}
