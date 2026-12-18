import { motion, useReducedMotion } from 'framer-motion'
import { MOBILE_PRIMARY, NAV_ITEMS, type View } from './navItems'

export type { View } from './navItems'

const ITEMS = NAV_ITEMS.filter((i) => MOBILE_PRIMARY.includes(i.id))

/**
 * Mobile bottom navigation, fixed: Overview, Vault, Cross-chain, Morpho, Settings.
 * A single neutral pill glides to the selected item. Hidden on large screens, where the sidebar lists every section.
 * Bottom padding clears Android gesture and 3-button bars (needs viewport-fit=cover, set in index.html).
 */
export function BottomNav({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  const reduce = useReducedMotion()
  const spring = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 420, damping: 34 }

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 px-3 pt-4 lg:hidden"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.875rem)', background: 'linear-gradient(180deg, transparent 0%, var(--nav-fade) 55%)' }}
      aria-label="Main navigation"
    >
      <ul
        className="mx-auto grid max-w-md grid-cols-5 rounded-[26px] p-1.5"
        style={{ background: 'var(--nav)', backdropFilter: 'blur(24px) saturate(160%)', WebkitBackdropFilter: 'blur(24px) saturate(160%)', border: '1px solid var(--line)', boxShadow: 'var(--card-shadow), 0 10px 28px rgba(0,0,0,0.12)' }}
      >
        {ITEMS.map((item) => {
          const active = value === item.id
          const Icon = item.icon
          return (
            <li key={item.id} className="min-w-0">
              <button
                type="button"
                onClick={() => onChange(item.id)}
                aria-current={active ? 'page' : undefined}
                className="relative flex min-h-[56px] w-full flex-col items-center justify-center gap-1 rounded-[20px] px-0 text-[10px] font-medium transition-colors duration-200 active:scale-[0.96]"
                style={{ color: active ? 'var(--ink)' : 'var(--subtle)' }}
              >
                {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-[20px]" style={{ background: 'var(--surface-2)', boxShadow: '0 0 18px var(--accent-glow)' }} transition={spring} aria-hidden />}
                <Icon className="relative size-5" strokeWidth={active ? 2.1 : 1.8} style={{ color: active ? 'var(--accent-hover)' : undefined }} aria-hidden />
                <span className="relative max-w-full truncate">{item.label}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
