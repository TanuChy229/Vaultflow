import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeftRight, Home, Settings, UserRound, type LucideIcon } from 'lucide-react'

export type View = 'home' | 'transactions' | 'profile' | 'settings'

const ITEMS: { id: View; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'transactions', label: 'Activity', icon: ArrowLeftRight },
  { id: 'profile', label: 'Profile', icon: UserRound },
  { id: 'settings', label: 'Settings', icon: Settings },
]

/**
 * Quiet floating navigation. One neutral pill glides to the active item, the active icon takes the single
 * accent color. Bottom padding clears Android gesture and 3-button bars (viewport-fit=cover in index.html).
 */
export function BottomNav({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  const reduce = useReducedMotion()
  const spring = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 520, damping: 40 }

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 px-3 pt-4"
      style={{
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.875rem)',
        background: 'linear-gradient(180deg, transparent 0%, var(--nav-fade) 55%)',
      }}
      aria-label="Main navigation"
    >
      <ul
        className="mx-auto grid max-w-md grid-cols-4 rounded-[26px] p-1.5"
        style={{
          background: 'var(--nav)',
          backdropFilter: 'blur(24px) saturate(160%)',
          WebkitBackdropFilter: 'blur(24px) saturate(160%)',
          border: '1px solid var(--line)',
          boxShadow: 'var(--card-shadow), 0 10px 28px rgba(0,0,0,0.12)',
        }}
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
                className="relative flex min-h-[56px] w-full flex-col items-center justify-center gap-1 rounded-[20px] px-1 text-[11px] font-medium transition-colors duration-200 active:scale-[0.96]"
                style={{ color: active ? 'var(--ink)' : 'var(--subtle)', transition: 'transform 120ms ease, color 200ms ease' }}
              >
                {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-[20px]" style={{ background: 'var(--surface-2)' }} transition={spring} aria-hidden />}
                <Icon className="relative size-[21px]" strokeWidth={active ? 2.1 : 1.8} style={{ color: active ? 'var(--accent)' : undefined }} aria-hidden />
                <span className="relative">{item.label}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
