import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/hooks/useTheme'

/** Sun/moon button for the top bar. Shows the theme you would switch to. */
export function ThemeToggle() {
  const { theme, toggle } = useTheme()
  const reduce = useReducedMotion()
  const next = theme === 'dark' ? 'light' : 'dark'
  const Icon = next === 'light' ? Sun : Moon

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full transition-colors hover:bg-[var(--surface-3)] active:scale-95"
      style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--ink)' }}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={next}
          className="flex items-center justify-center"
          initial={reduce ? false : { opacity: 0, rotate: -70, scale: 0.6 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, rotate: 70, scale: 0.6 }}
          transition={{ duration: reduce ? 0 : 0.18, ease: 'easeOut' }}
        >
          <Icon className="size-[18px]" strokeWidth={1.9} aria-hidden />
        </motion.span>
      </AnimatePresence>
    </button>
  )
}
