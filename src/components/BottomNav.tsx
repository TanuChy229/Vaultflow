import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Ellipsis } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MOBILE_PRIMARY, NAV_ITEMS, type View } from './navItems'

export type { View } from './navItems'

const PRIMARY = NAV_ITEMS.filter((i) => MOBILE_PRIMARY.includes(i.id))
const MORE = NAV_ITEMS.filter((i) => !MOBILE_PRIMARY.includes(i.id))

/**
 * Mobile bottom navigation: four primary sections plus a More menu holding the other four.
 * A single neutral pill glides to the selected item. Hidden on large screens, where the sidebar takes over.
 * Bottom padding clears Android gesture and 3-button bars (needs viewport-fit=cover, set in index.html).
 */
export function BottomNav({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  const reduce = useReducedMotion()
  const spring = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 420, damping: 34 }
  const [moreOpen, setMoreOpen] = useState(false)
  const inMore = MORE.some((i) => i.id === value)

  useEffect(() => {
    if (!moreOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [moreOpen])

  const select = (id: View) => {
    setMoreOpen(false)
    onChange(id)
  }

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 px-3 pt-4 lg:hidden"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.875rem)', background: 'linear-gradient(180deg, transparent 0%, var(--nav-fade) 55%)' }}
      aria-label="Main navigation"
    >
      <AnimatePresence>
        {moreOpen && (
          <>
            <button type="button" aria-label="Close menu" tabIndex={-1} className="fixed inset-0 z-[-1] cursor-default" onClick={() => setMoreOpen(false)} />
            <motion.ul
              initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: reduce ? 0 : 0.16 }}
              className="mx-auto mb-2 max-w-md space-y-1 rounded-3xl p-2"
              style={{ background: 'var(--sheet)', border: '1px solid var(--line)', boxShadow: 'var(--card-shadow), 0 16px 40px rgba(0,0,0,0.2)' }}
              role="menu"
            >
              {MORE.map((item) => {
                const Icon = item.icon
                const active = value === item.id
                return (
                  <li key={item.id} role="none">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => select(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-sm font-medium transition-colors hover:bg-[var(--surface-3)] active:scale-[0.98]"
                      style={{ color: active ? 'var(--ink)' : 'var(--ink-2)', background: active ? 'var(--surface-2)' : undefined }}
                    >
                      <Icon className="size-[18px]" style={{ color: active ? 'var(--accent-hover)' : 'var(--muted)' }} aria-hidden /> {item.label}
                    </button>
                  </li>
                )
              })}
            </motion.ul>
          </>
        )}
      </AnimatePresence>

      <ul
        className="mx-auto grid max-w-md grid-cols-5 rounded-[26px] p-1.5"
        style={{ background: 'var(--nav)', backdropFilter: 'blur(24px) saturate(160%)', WebkitBackdropFilter: 'blur(24px) saturate(160%)', border: '1px solid var(--line)', boxShadow: 'var(--card-shadow), 0 10px 28px rgba(0,0,0,0.12)' }}
      >
        {PRIMARY.map((item) => {
          const active = value === item.id
          const Icon = item.icon
          return (
            <li key={item.id} className="min-w-0">
              <button
                type="button"
                onClick={() => select(item.id)}
                aria-current={active ? 'page' : undefined}
                className="relative flex min-h-[56px] w-full flex-col items-center justify-center gap-1 rounded-[20px] px-0.5 text-[10px] font-medium transition-colors duration-200 active:scale-[0.96]"
                style={{ color: active ? 'var(--ink)' : 'var(--subtle)' }}
              >
                {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-[20px]" style={{ background: 'var(--surface-2)' }} transition={spring} aria-hidden />}
                <Icon className="relative size-5" strokeWidth={active ? 2.1 : 1.8} style={{ color: active ? 'var(--accent-hover)' : undefined }} aria-hidden />
                <span className="relative max-w-full truncate">{item.label === 'Send & Receive' ? 'Send' : item.label}</span>
              </button>
            </li>
          )
        })}
        <li className="min-w-0">
          <button
            type="button"
            onClick={() => setMoreOpen((o) => !o)}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            className="relative flex min-h-[56px] w-full flex-col items-center justify-center gap-1 rounded-[20px] px-0.5 text-[10px] font-medium transition-colors duration-200 active:scale-[0.96]"
            style={{ color: inMore || moreOpen ? 'var(--ink)' : 'var(--subtle)' }}
          >
            {inMore && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-[20px]" style={{ background: 'var(--surface-2)' }} transition={spring} aria-hidden />}
            <Ellipsis className="relative size-5" style={{ color: inMore ? 'var(--accent-hover)' : undefined }} aria-hidden />
            <span className="relative">More</span>
          </button>
        </li>
      </ul>
    </nav>
  )
}
