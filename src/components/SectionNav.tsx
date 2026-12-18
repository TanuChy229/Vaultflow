import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef } from 'react'

export type View = 'overview' | 'send' | 'vault' | 'crosschain' | 'circle' | 'morpho' | 'transactions' | 'settings'

export const SECTIONS: { id: View; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'send', label: 'Send & Receive' },
  { id: 'vault', label: 'Vault' },
  { id: 'crosschain', label: 'Cross-chain' },
  { id: 'circle', label: 'Circle Ecosystem' },
  { id: 'morpho', label: 'Morpho' },
  { id: 'transactions', label: 'Transactions' },
  { id: 'settings', label: 'Settings' },
]

/** Sticky, horizontally scrollable section tabs. The selected tab scrolls into view and a pill glides to it. */
export function SectionNav({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  const reduce = useReducedMotion()
  const refs = useRef(new Map<View, HTMLButtonElement>())

  useEffect(() => {
    refs.current.get(value)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [value, reduce])

  return (
    <nav aria-label="Sections" className="sticky top-0 z-30 -mx-4 mb-3 px-4 py-2" style={{ background: 'var(--nav-fade)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderBottom: '1px solid var(--line)' }}>
      <ul className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {SECTIONS.map((s) => {
          const active = value === s.id
          return (
            <li key={s.id} className="shrink-0">
              <button
                ref={(el) => {
                  if (el) refs.current.set(s.id, el)
                }}
                type="button"
                onClick={() => onChange(s.id)}
                aria-current={active ? 'page' : undefined}
                className="relative flex min-h-10 items-center rounded-full px-3.5 text-[13px] font-medium transition-colors"
                style={{ color: active ? 'var(--accent-ink)' : 'var(--muted)' }}
              >
                {active && <motion.span layoutId="section-pill" className="absolute inset-0 rounded-full" style={{ background: 'var(--accent)' }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }} aria-hidden />}
                <span className="relative whitespace-nowrap">{s.label}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
