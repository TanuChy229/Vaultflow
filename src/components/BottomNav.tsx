import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeftRight, FileCode2, Globe, Layers, LayoutDashboard, Settings, Sprout, Vault, Wallet, Zap, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, type CSSProperties } from 'react'
import type { View } from './navItems'

export type { View } from './navItems'

type Fx = 'pulse' | 'glow' | 'globe' | 'float' | 'wallet' | 'arrows' | 'layers' | 'energy' | 'code' | 'gear'

interface Item {
  id: string
  label: string
  icon: LucideIcon
  /** This item's own color. */
  color: string
  /** Its own idle animation. */
  fx: Fx
  /** The existing page it opens, and which part of it. */
  view: View
  target?: string
}

/** Ten items in one row. Each opens an existing page or a panel on one. */
const ITEMS: readonly Item[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, color: '#2f7bff', fx: 'pulse', view: 'overview' },
  { id: 'vault', label: 'Vault', icon: Vault, color: '#a855f7', fx: 'glow', view: 'vault' },
  { id: 'crosschain', label: 'Cross-chain', icon: Globe, color: '#22d3ee', fx: 'globe', view: 'crosschain' },
  { id: 'morpho', label: 'Morpho', icon: Sprout, color: '#10b981', fx: 'float', view: 'morpho' },
  { id: 'wallets', label: 'Wallets', icon: Wallet, color: '#8b5cf6', fx: 'wallet', view: 'circle', target: 'wallets' },
  { id: 'cctp', label: 'CCTP V2', icon: ArrowLeftRight, color: '#2dd4bf', fx: 'arrows', view: 'crosschain', target: 'cctp' },
  { id: 'gateway', label: 'Gateway', icon: Layers, color: '#4169e1', fx: 'layers', view: 'crosschain', target: 'gateway' },
  { id: 'paymaster', label: 'Paymaster', icon: Zap, color: '#f97316', fx: 'energy', view: 'circle', target: 'paymaster' },
  { id: 'contracts', label: 'Contracts', icon: FileCode2, color: '#ec4899', fx: 'code', view: 'circle', target: 'contracts' },
  { id: 'settings', label: 'Settings', icon: Settings, color: '#b8c0cc', fx: 'gear', view: 'settings' },
]

/** CSS animation applied to the icon itself. */
const ICON_FX: Partial<Record<Fx, string>> = {
  glow: 'nav-glow 2.4s ease-in-out infinite',
  globe: 'nav-spin-y 5s linear infinite',
  float: 'nav-float 2.8s ease-in-out infinite',
  wallet: 'nav-glow 1.7s ease-in-out infinite',
  arrows: 'nav-arrows 1.6s ease-in-out infinite',
  energy: 'nav-energy 1.5s ease-in-out infinite',
  code: 'nav-glow 2.1s ease-in-out infinite',
  gear: 'nav-spin 8s linear infinite',
}

const withColor = (c: string): CSSProperties => ({ ['--nc' as string]: c })

/** An item is current when it opens the page and the part of it that is showing. */
function isActive(item: Item, view: View, target?: string) {
  return item.view === view && item.target === target
}

function NavButton({ item, active, onGo }: { item: Item; active: boolean; onGo: () => void }) {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLButtonElement>(null)
  const Icon = item.icon
  const c = item.color

  // Keep the current item in view when the row scrolls.
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [active, reduce])

  return (
    <li className="snap-center">
      <motion.button
        ref={ref}
        type="button"
        onClick={onGo}
        whileTap={reduce ? undefined : { scale: 0.9 }}
        aria-current={active ? 'page' : undefined}
        className="relative flex h-[66px] w-[64px] flex-col items-center justify-center gap-1 rounded-[20px] text-[10px] font-medium transition-[background,box-shadow,border-color] duration-300"
        style={{
          ...withColor(c),
          background: active ? `color-mix(in srgb, ${c} 20%, transparent)` : 'transparent',
          border: `1px solid ${active ? `color-mix(in srgb, ${c} 52%, transparent)` : 'transparent'}`,
          boxShadow: active ? `0 0 20px color-mix(in srgb, ${c} 36%, transparent), inset 0 0 14px color-mix(in srgb, ${c} 14%, transparent)` : 'none',
          color: active ? 'var(--ink)' : 'var(--ink-2)',
        }}
      >
        <span
          className="relative flex size-9 items-center justify-center rounded-xl transition-all duration-300"
          style={{
            background: active ? `linear-gradient(145deg, ${c}, color-mix(in srgb, ${c} 58%, #000))` : `color-mix(in srgb, ${c} 14%, transparent)`,
            border: `1px solid color-mix(in srgb, ${c} ${active ? 70 : 30}%, transparent)`,
            boxShadow: active ? `0 4px 16px color-mix(in srgb, ${c} 55%, transparent)` : `0 0 10px color-mix(in srgb, ${c} 14%, transparent)`,
            perspective: 120,
          }}
        >
          {item.fx === 'pulse' && <span className="nav-fx absolute inset-0 rounded-xl" style={{ border: `1.5px solid ${c}`, animation: 'nav-pulse 2.2s ease-out infinite' }} aria-hidden />}
          {item.fx === 'layers' && (
            <>
              <span className="nav-fx absolute inset-0 rounded-xl" style={{ border: `1.5px solid ${c}`, animation: 'nav-layer 2.4s ease-out infinite' }} aria-hidden />
              <span className="nav-fx absolute inset-0 rounded-xl" style={{ border: `1.5px solid ${c}`, animation: 'nav-layer 2.4s ease-out 1.2s infinite' }} aria-hidden />
            </>
          )}
          <span className="nav-fx relative flex" style={{ animation: ICON_FX[item.fx] }}>
            <Icon className="size-[18px]" strokeWidth={active ? 2.2 : 1.9} style={{ color: active ? '#ffffff' : c }} aria-hidden />
          </span>
        </span>
        <span className="max-w-full truncate px-0.5 leading-none" style={{ fontWeight: active ? 600 : 500 }}>
          {item.label}
        </span>
      </motion.button>
    </li>
  )
}

/**
 * Mobile bottom navigation: ten items in ONE horizontally scrollable row, each with its own color and animation.
 * Hidden on large screens, where the sidebar takes over. Bottom padding clears Android gesture bars.
 */
export function BottomNav({ view, target, onGo }: { view: View; target?: string; onGo: (view: View, target?: string) => void }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 px-3 pt-4 lg:hidden"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.875rem)', background: 'linear-gradient(180deg, transparent 0%, var(--nav-fade) 55%)' }}
      aria-label="Main navigation"
    >
      <div
        className="mx-auto max-w-md rounded-[28px]"
        style={{ background: 'var(--nav)', backdropFilter: 'blur(24px) saturate(170%)', WebkitBackdropFilter: 'blur(24px) saturate(170%)', border: '1px solid var(--line)', boxShadow: 'var(--card-shadow), 0 12px 32px rgba(0,0,0,0.18)' }}
      >
        <ul className="no-scrollbar flex snap-x snap-proximity gap-1 overflow-x-auto overscroll-x-contain p-1.5">
          {ITEMS.map((item) => (
            <NavButton key={item.id} item={item} active={isActive(item, view, target)} onGo={() => onGo(item.view, item.target)} />
          ))}
        </ul>
      </div>
    </nav>
  )
}
