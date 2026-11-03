import { motion, useAnimationControls, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Download, Lock, Send, type LucideIcon } from 'lucide-react'
import type { VaultData } from '@/hooks/useVaultData'
import type { VaultNetwork } from '@/vaultflow/network'

export type Tab = 'send' | 'receive' | 'deposit' | 'withdraw'

interface Action {
  id: Tab
  label: string
  icon: LucideIcon
  /** Direction the icon nudges on tap, hinting where the money goes. */
  nudge: { x: number; y: number }
}

const ACTIONS: Action[] = [
  { id: 'send', label: 'Send', icon: Send, nudge: { x: 5, y: -5 } },
  { id: 'receive', label: 'Receive', icon: Download, nudge: { x: 0, y: 5 } },
  { id: 'deposit', label: 'Deposit', icon: ArrowDownToLine, nudge: { x: 0, y: 5 } },
  { id: 'withdraw', label: 'Withdraw', icon: ArrowUpFromLine, nudge: { x: 0, y: -5 } },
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

/** Time the tap animation gets to play before the sheet slides in. */
const OPEN_DELAY_MS = 260

/** Six sparks that burst outward from the icon on every tap. */
const SPARKS = [0, 60, 120, 180, 240, 300].map((deg) => ({ x: Math.cos((deg * Math.PI) / 180) * 34, y: Math.sin((deg * Math.PI) / 180) * 34 }))

interface ButtonProps {
  action: Action
  index: number
  lock?: string
  needsWallet: boolean
  onOpen: (tab: Tab) => void
}

/** One action. Every tap plays a ripple ring and a directional icon nudge, then opens its sheet. */
function ActionButton({ action: a, index, lock, needsWallet, onOpen }: ButtonProps) {
  const reduce = useReducedMotion()
  const iconControls = useAnimationControls()
  const circleControls = useAnimationControls()
  const [ripple, setRipple] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const locked = Boolean(lock)

  const tap = () => {
    if (reduce) {
      onOpen(a.id)
      return
    }
    setRipple((n) => n + 1)
    const { x, y } = a.nudge
    void iconControls.start({
      x: [0, x * 2, -x * 0.4, 0],
      y: [0, y * 2, -y * 0.4, 0],
      scale: [1, 1.4, 0.92, 1],
      rotate: [0, -14, 8, 0],
      transition: { duration: 0.6, ease: 'easeOut', times: [0, 0.35, 0.7, 1] },
    })
    void circleControls.start({ opacity: [0, 1, 0], transition: { duration: 0.6, ease: 'easeOut' } })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => onOpen(a.id), OPEN_DELAY_MS)
  }

  return (
    <motion.button
      type="button"
      disabled={locked}
      onClick={tap}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={reduce || locked ? undefined : { scale: 0.9 }}
      transition={{ duration: 0.28, delay: reduce ? 0 : index * 0.04, ease: [0.25, 0.1, 0.25, 1] }}
      className="group flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-2xl px-1 py-3 transition-colors duration-200 enabled:hover:bg-[var(--surface-3)] disabled:cursor-not-allowed"
      aria-label={locked ? `${a.label} (unavailable: ${lock})` : a.label}
    >
      <span
        className="relative flex size-12 items-center justify-center rounded-full"
        style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', color: locked ? 'var(--subtle)' : 'var(--ink)', opacity: locked ? 0.55 : 1 }}
      >
        <motion.span
          animate={circleControls}
          initial={{ opacity: 0 }}
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{ background: 'var(--accent-soft)', boxShadow: '0 0 20px 2px var(--accent-glow)' }}
          aria-hidden
        />
        {ripple > 0 && (
          <span key={ripple} className="pointer-events-none absolute inset-0" aria-hidden>
            {[0, 0.12].map((delay, ring) => (
              <motion.span
                key={ring}
                className="absolute inset-0 rounded-full"
                style={{ border: '2px solid var(--accent)' }}
                initial={{ opacity: 0.8, scale: 0.9 }}
                animate={{ opacity: 0, scale: ring === 0 ? 1.9 : 2.5 }}
                transition={{ duration: 0.6, delay, ease: 'easeOut' }}
              />
            ))}
            {SPARKS.map((spark, n) => (
              <motion.span
                key={n}
                className="absolute left-1/2 top-1/2 -ml-[3px] -mt-[3px] size-1.5 rounded-full"
                style={{ background: n % 2 ? 'var(--ink)' : 'var(--accent)' }}
                initial={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                animate={{ opacity: 0, x: spark.x, y: spark.y, scale: 0.3 }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
              />
            ))}
          </span>
        )}
        <motion.span animate={iconControls} className="flex items-center justify-center">
          <a.icon className="size-5" strokeWidth={1.9} aria-hidden />
        </motion.span>
        {locked && (
          <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full" style={{ background: 'var(--sheet)', border: '1px solid var(--line)' }}>
            <Lock className="size-2.5" style={{ color: 'var(--muted)' }} aria-hidden />
          </span>
        )}
      </span>
      <span className="text-[13px] font-medium leading-none" style={{ color: locked ? 'var(--subtle)' : 'var(--ink)' }}>
        {a.label}
      </span>
      {(locked || needsWallet) && (
        <span className="-mt-1 text-[10px] leading-none" style={{ color: 'var(--subtle)' }}>
          {locked ? shortLock(lock ?? '') : 'Connect wallet'}
        </span>
      )}
    </motion.button>
  )
}

/**
 * Four quiet actions in one row. Send is the single emphasized action; the rest are neutral.
 * Locked actions are genuinely disabled, show a lock, and the reason is printed underneath.
 */
export function ActionBar({ onOpen, locks, connected }: Props) {
  const firstReason = locks.deposit ?? locks.withdraw

  return (
    <div>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Actions">
        {ACTIONS.map((a, i) => {
          const lock = a.id === 'deposit' ? locks.deposit : a.id === 'withdraw' ? locks.withdraw : undefined
          const needsWallet = !connected && !lock && (a.id === 'send' || a.id === 'receive')
          return <ActionButton key={a.id} action={a} index={i} lock={lock} needsWallet={needsWallet} onOpen={onOpen} />
        })}
      </div>
      {firstReason && (
        <p className="mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs text-pretty" style={{ background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--muted)' }} role="status">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{firstReason} Send and Receive still work.</span>
        </p>
      )}
    </div>
  )
}
