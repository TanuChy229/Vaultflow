import { motion, useReducedMotion } from 'framer-motion'
import { NAV_ITEMS, type View } from './navItems'

/** Desktop sidebar with all eight sections. Hidden below the lg breakpoint, where the bottom bar is used. */
export function SideNav({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  const reduce = useReducedMotion()
  return (
    <nav className="fixed bottom-0 left-0 top-0 z-30 hidden w-60 flex-col gap-1 px-3 pb-6 pt-24 lg:flex" aria-label="Main navigation" style={{ borderRight: '1px solid var(--line)', background: 'var(--surface)' }}>
      {NAV_ITEMS.map((item) => {
        const active = value === item.id
        const Icon = item.icon
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            aria-current={active ? 'page' : undefined}
            className="relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors hover:bg-[var(--surface-3)] active:scale-[0.98]"
            style={{ color: active ? 'var(--ink)' : 'var(--muted)' }}
          >
            {active && <motion.span layoutId="side-pill" className="absolute inset-0 rounded-xl" style={{ background: 'var(--surface-2)' }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }} aria-hidden />}
            <Icon className="relative size-[18px]" strokeWidth={active ? 2.1 : 1.8} style={{ color: active ? 'var(--accent-hover)' : undefined }} aria-hidden />
            <span className="relative">{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
