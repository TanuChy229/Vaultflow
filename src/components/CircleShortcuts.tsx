import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeftRight, CircleDollarSign, FileCode2, Fuel, LayoutGrid, Layers, Wallet, type LucideIcon } from 'lucide-react'
import type { View } from '@/components/navItems'

interface Shortcut {
  id: string
  label: string
  icon: LucideIcon
  /** Subtle Circle-family accent (blue, cyan, purple, teal). */
  color: string
  /** Where it goes inside the app. 'More' opens the full Circle Ecosystem page (wallets, contracts, console and docs). */
  view?: View
  target?: string
  href?: string
}

const SHORTCUTS: readonly Shortcut[] = [
  { id: 'usdc', label: 'USDC', icon: CircleDollarSign, color: '#3b82f6', view: 'sendreceive' },
  { id: 'wallets', label: 'Wallets', icon: Wallet, color: '#8b5cf6', view: 'circle', target: 'wallets' },
  { id: 'cctp', label: 'CCTP V2', icon: ArrowLeftRight, color: '#22d3ee', view: 'crosschain', target: 'cctp' },
  { id: 'gateway', label: 'Gateway', icon: Layers, color: '#14b8a6', view: 'crosschain', target: 'gateway' },
  { id: 'paymaster', label: 'Paymaster', icon: Fuel, color: '#6366f1', view: 'circle', target: 'paymaster' },
  { id: 'contracts', label: 'Contracts', icon: FileCode2, color: '#a78bfa', view: 'circle', target: 'contracts' },
  { id: 'more', label: 'More', icon: LayoutGrid, color: '#38bdf8', view: 'circle' },
]

interface Props {
  onGo: (view: View, target?: string) => void
}

/** One compact, scrollable row of Circle shortcuts. Every tile opens a real screen or an official Circle page. */
export function CircleShortcuts({ onGo }: Props) {
  const reduce = useReducedMotion()

  return (
    <section aria-labelledby="circle-shortcuts-title">
      <h2 id="circle-shortcuts-title" className="mb-1 px-1 text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--subtle)' }}>
        Circle ecosystem
      </h2>
      <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0" style={{ scrollPaddingInline: '1rem' }}>
        {SHORTCUTS.map((s, i) => {
          const Icon = s.icon
          const tile = (
            <>
              <span
                className="relative flex size-11 items-center justify-center rounded-2xl"
                style={{
                  background: `color-mix(in srgb, ${s.color} 14%, transparent)`,
                  border: `1px solid color-mix(in srgb, ${s.color} 32%, transparent)`,
                  boxShadow: `0 0 14px color-mix(in srgb, ${s.color} 16%, transparent)`,
                }}
                aria-hidden
              >
                <Icon className="size-[18px]" strokeWidth={1.7} style={{ color: s.color }} />
              </span>
              <span className="text-[11px] font-medium leading-none" style={{ color: 'var(--ink-2)' }}>
                {s.label}
              </span>
            </>
          )
          const cls = 'flex w-[68px] shrink-0 snap-start flex-col items-center gap-1.5 rounded-2xl px-1 py-1.5 outline-offset-2'
          const motionProps = {
            initial: reduce ? false : { opacity: 0, y: 8 },
            animate: { opacity: 1, y: 0 },
            transition: { delay: reduce ? 0 : i * 0.03, duration: 0.22 },
            whileTap: reduce ? undefined : { scale: 0.9 },
          } as const

          return (
            <li key={s.id} className="shrink-0">
              {s.href ? (
                <motion.a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`${s.label} (opens Circle in a new tab)`} className={cls} {...motionProps}>
                  {tile}
                </motion.a>
              ) : (
                <motion.button type="button" onClick={() => s.view && onGo(s.view, s.target)} className={cls} {...motionProps}>
                  {tile}
                </motion.button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
