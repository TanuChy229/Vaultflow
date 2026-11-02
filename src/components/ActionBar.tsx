import { ArrowDownToLine, ArrowUpFromLine, Landmark, Lock, PiggyBank, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { VaultNetwork } from '@/vaultflow/network'

export type Tab = 'send' | 'receive' | 'deposit' | 'withdraw'

interface Action {
  id: Tab
  label: string
  hint: string
  icon: LucideIcon
}

const ACTIONS: Action[] = [
  { id: 'send', label: 'Send', hint: 'To an address', icon: ArrowUpFromLine },
  { id: 'receive', label: 'Receive', hint: 'Copy address', icon: ArrowDownToLine },
  { id: 'deposit', label: 'Deposit', hint: 'Wallet to vault', icon: PiggyBank },
  { id: 'withdraw', label: 'Withdraw', hint: 'Vault to wallet', icon: Landmark },
]

/** Four primary actions as large, labelled targets. Locked states say why instead of hiding. */
export function ActionBar({ value, onChange, network }: { value: Tab; onChange: (tab: Tab) => void; network: VaultNetwork }) {
  const locked = (id: Tab) => (id === 'deposit' && !network.depositsEnabled) || (id === 'withdraw' && !network.vault)
  return (
    <div className="grid grid-cols-4 gap-2" role="tablist" aria-label="Actions">
      {ACTIONS.map(({ id, label, hint, icon: Icon }) => {
        const active = value === id
        const isLocked = locked(id)
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            className={cn(
              'group flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center transition-all active:scale-[0.97]',
              active ? 'text-white shadow-lg' : 'hover:bg-white/70',
            )}
            style={active ? { background: 'var(--accent)' } : { background: 'rgba(255,255,255,0.5)', border: '1px solid rgba(255,255,255,0.66)' }}
          >
            <span
              className="relative flex size-10 items-center justify-center rounded-full"
              style={{ background: active ? 'rgba(255,255,255,0.16)' : 'rgba(18,45,69,0.07)' }}
            >
              <Icon className="size-5" />
              {isLocked && (
                <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-white" style={{ color: 'var(--warn)' }}>
                  <Lock className="size-2.5" aria-label="Unavailable" />
                </span>
              )}
            </span>
            <span className="text-xs font-semibold">{label}</span>
            <span className="text-[10px] leading-tight" style={{ opacity: active ? 0.8 : 0.65 }}>
              {hint}
            </span>
          </button>
        )
      })}
    </div>
  )
}
