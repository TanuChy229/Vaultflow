import { motion, useReducedMotion } from 'framer-motion'
import { Download, HandCoins, Inbox, Lock, Send, type LucideIcon } from 'lucide-react'
import type { VaultData } from '@/hooks/useVaultData'
import type { VaultNetwork } from '@/vaultflow/network'
import { Icon3D } from './Icon3D'

export type Tab = 'send' | 'receive' | 'deposit' | 'withdraw'

interface Action {
  id: Tab
  label: string
  hint: string
  icon: LucideIcon
  card: string
  hi: string
  lo: string
  glow: string
}

const ACTIONS: Action[] = [
  { id: 'send', label: 'Send', hint: 'Pay any address', icon: Send, card: 'linear-gradient(150deg, #3b82ff 0%, #1d4ed8 55%, #112c86 100%)', hi: '#7db0ff', lo: '#1d4ed8', glow: 'rgba(47,123,255,0.65)' },
  { id: 'receive', label: 'Receive', hint: 'Get paid in USDC', icon: Download, card: 'linear-gradient(150deg, #10b981 0%, #047857 55%, #05402f 100%)', hi: '#6ee7b7', lo: '#059669', glow: 'rgba(16,185,129,0.6)' },
  { id: 'deposit', label: 'Deposit', hint: 'Add to your vault', icon: Inbox, card: 'linear-gradient(150deg, #b366ff 0%, #6d28d9 55%, #34107a 100%)', hi: '#d8b4fe', lo: '#7c3aed', glow: 'rgba(168,85,247,0.65)' },
  { id: 'withdraw', label: 'Withdraw', hint: 'Back to your wallet', icon: HandCoins, card: 'linear-gradient(150deg, #f4511e 0%, #c2261c 55%, #7a1410 100%)', hi: '#ffab91', lo: '#dc3b1a', glow: 'rgba(244,81,30,0.6)' },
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

/** Short reason shown on a locked card. The full sentence is printed under the grid. */
function shortLock(reason: string): string {
  if (/not live/i.test(reason)) return 'Vault not live'
  if (/verifying/i.test(reason)) return 'Verifying vault…'
  if (/connect/i.test(reason)) return 'Connect wallet'
  if (/no vault balance/i.test(reason)) return 'No vault balance'
  if (/paused/i.test(reason)) return 'Vault paused'
  return 'Unavailable'
}

interface Props {
  onOpen: (tab: Tab) => void
  locks: Locks
  connected: boolean
}

/** Four glowing action cards in a two-column grid. Locked cards are genuinely disabled and say why. */
export function ActionBar({ onOpen, locks, connected }: Props) {
  const reduce = useReducedMotion()
  const firstReason = locks.deposit ?? locks.withdraw

  return (
    <div>
      <div className="grid grid-cols-2 gap-3" role="group" aria-label="Actions">
        {ACTIONS.map((a, i) => {
          const lock = a.id === 'deposit' ? locks.deposit : a.id === 'withdraw' ? locks.withdraw : undefined
          const locked = Boolean(lock)
          const needsWallet = !connected && !locked && (a.id === 'send' || a.id === 'receive')
          return (
            <motion.button
              key={a.id}
              type="button"
              disabled={locked}
              onClick={() => onOpen(a.id)}
              initial={reduce ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: reduce ? 0 : i * 0.06, ease: [0.25, 0.1, 0.25, 1] }}
              className="group relative min-h-[136px] overflow-hidden rounded-[26px] p-4 text-left text-white transition-[transform,filter,box-shadow] duration-200 enabled:hover:-translate-y-1 enabled:hover:brightness-110 enabled:active:scale-[0.97] disabled:cursor-not-allowed"
              style={
                locked
                  ? { background: 'linear-gradient(150deg, #3b4a63 0%, #1e293b 100%)', boxShadow: '0 0 0 1px rgba(255,255,255,0.1), 0 10px 22px rgba(2,8,23,0.4)' }
                  : { background: a.card, boxShadow: `0 0 0 1px rgba(255,255,255,0.26), 0 16px 34px ${a.glow}, inset 0 1px 0 rgba(255,255,255,0.35)` }
              }
              aria-label={locked ? `${a.label} (unavailable: ${lock})` : a.label}
            >
              <span className="pointer-events-none absolute -right-8 -top-10 size-32 rounded-full" style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.28) 0%, transparent 68%)' }} aria-hidden />
              <a.icon className="pointer-events-none absolute -bottom-5 -right-4 size-24 -rotate-12 text-white/10" aria-hidden />
              <div className={locked ? 'opacity-60 grayscale' : undefined}>
                <Icon3D icon={a.icon} hi={locked ? '#94a3b8' : a.hi} lo={locked ? '#475569' : a.lo} glow={locked ? 'rgba(0,0,0,0.3)' : a.glow} size={52} />
              </div>
              <div className="relative mt-3">
                <p className="display text-lg font-bold leading-none">{a.label}</p>
                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-white/85">
                  {locked ? (
                    <>
                      <Lock className="size-3 shrink-0" aria-hidden /> {shortLock(lock ?? '')}
                    </>
                  ) : needsWallet ? (
                    'Connect wallet first'
                  ) : (
                    a.hint
                  )}
                </p>
              </div>
            </motion.button>
          )
        })}
      </div>
      {firstReason && (
        <p className="mt-3 flex items-start gap-2 rounded-2xl px-3 py-2.5 text-xs text-pretty text-white/85" style={{ background: 'rgba(251,191,36,0.12)', border: '1px solid rgba(251,191,36,0.35)' }} role="status">
          <Lock className="mt-0.5 size-3.5 shrink-0 text-amber-300" aria-hidden />
          <span>
            <strong className="text-amber-200">Unavailable:</strong> {firstReason} Send and Receive still work.
          </span>
        </p>
      )}
    </div>
  )
}
