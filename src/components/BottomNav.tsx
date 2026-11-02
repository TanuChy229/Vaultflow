import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeftRight, Home, Settings, UserRound, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'

export type View = 'home' | 'transactions' | 'profile' | 'settings'

interface Item {
  id: View
  label: string
  icon: LucideIcon
  /** Pill fill when active. Every stop keeps white text above 4.5:1 contrast. */
  gradient: string
  /** Soft colored glow under the active pill. */
  glow: string
  /** Icon color on the light inactive background. */
  icon500: string
  /** Icon color on the saturated active pill. */
  iconOnActive: string
  /** Faint tint of the accent for the inactive background. */
  tint: string
}

const ITEMS: Item[] = [
  {
    id: 'home',
    label: 'Home',
    icon: Home,
    gradient: 'linear-gradient(135deg, #0b2447 0%, #0f3460 100%)',
    glow: '0 8px 22px rgba(6,182,212,0.42)',
    icon500: '#0891b2',
    iconOnActive: '#22d3ee',
    tint: 'rgba(6,182,212,0.10)',
  },
  {
    id: 'transactions',
    label: 'Activity',
    icon: ArrowLeftRight,
    gradient: 'linear-gradient(135deg, #8b5cf6 0%, #5b21b6 100%)',
    glow: '0 8px 22px rgba(124,58,237,0.42)',
    icon500: '#7c3aed',
    iconOnActive: '#ddd6fe',
    tint: 'rgba(124,58,237,0.09)',
  },
  {
    id: 'profile',
    label: 'Profile',
    icon: UserRound,
    gradient: 'linear-gradient(135deg, #0d9488 0%, #047857 100%)',
    glow: '0 8px 22px rgba(20,184,166,0.42)',
    icon500: '#0d9488',
    iconOnActive: '#5eead4',
    tint: 'rgba(20,184,166,0.10)',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    gradient: 'linear-gradient(135deg, #d97706 0%, #c2410c 100%)',
    glow: '0 8px 22px rgba(234,88,12,0.42)',
    icon500: '#ea580c',
    iconOnActive: '#fed7aa',
    tint: 'rgba(245,158,11,0.12)',
  },
]

/**
 * Floating bottom navigation. Each item has its own accent. The active item gets a gradient pill with a soft
 * glow and white label; inactive items stay light with a colored icon and a dark label. Bottom padding clears
 * Android gesture and 3-button system bars (needs viewport-fit=cover, set in index.html).
 */
export function BottomNav({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  const reduce = useReducedMotion()
  const spring = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 420, damping: 32 }

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 px-3 pt-3"
      style={{
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.875rem)',
        background: 'linear-gradient(180deg, rgba(243,248,252,0) 0%, rgba(243,248,252,0.94) 45%)',
      }}
      aria-label="Main navigation"
    >
      <ul
        className="mx-auto grid max-w-md grid-cols-4 gap-1.5 rounded-[30px] p-2"
        style={{
          background: 'rgba(255,255,255,0.94)',
          backdropFilter: 'blur(24px) saturate(180%)',
          WebkitBackdropFilter: 'blur(24px) saturate(180%)',
          border: '1px solid rgba(11,36,71,0.08)',
          boxShadow: '0 14px 36px rgba(11,36,71,0.18), 0 2px 6px rgba(11,36,71,0.06)',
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
                className={cn(
                  'group relative flex min-h-[60px] w-full flex-col items-center justify-center gap-1 overflow-hidden rounded-[22px] px-1 text-[11px] font-semibold',
                  'transition-colors duration-200 active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-2',
                )}
                style={{ color: active ? '#ffffff' : 'var(--ink)', outlineColor: item.icon500, transition: 'transform 120ms ease, color 200ms ease' }}
              >
                {/* Inactive: clean light tint */}
                <span className="absolute inset-0 rounded-[22px] transition-opacity duration-200 group-hover:opacity-100" style={{ background: item.tint, opacity: active ? 0 : 0.7 }} aria-hidden />
                {/* Active: gradient pill with glow, fades and scales in */}
                <motion.span
                  className="absolute inset-0 rounded-[22px]"
                  style={{ background: item.gradient, boxShadow: item.glow }}
                  initial={false}
                  animate={{ opacity: active ? 1 : 0, scale: active ? 1 : 0.88 }}
                  transition={spring}
                  aria-hidden
                />
                <motion.span className="relative flex items-center justify-center" animate={{ y: active ? -1 : 0, scale: active ? 1.08 : 1 }} transition={spring}>
                  <Icon className="size-[22px]" strokeWidth={2.1} style={{ color: active ? item.iconOnActive : item.icon500 }} aria-hidden />
                </motion.span>
                <span className="relative leading-none">{item.label}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
