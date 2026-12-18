import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import type { Tab } from './ActionBar'

export type SheetKey = Tab | 'morpho-deposit' | 'morpho-withdraw'

const TITLES: Record<SheetKey, { title: string }> = {
  send: { title: 'Send USDC' },
  receive: { title: 'Receive USDC' },
  deposit: { title: 'Deposit to vault' },
  withdraw: { title: 'Withdraw from vault' },
  swap: { title: 'Swap' },
  'morpho-deposit': { title: 'Deposit to Morpho vault' },
  'morpho-withdraw': { title: 'Withdraw from Morpho vault' },
}

/** Bottom sheet holding the real transaction forms. Closes on Escape, backdrop tap, or the close button. */
export function ActionSheet({ tab, onClose, children }: { tab: SheetKey | null; onClose: () => void; children: ReactNode }) {
  const reduce = useReducedMotion()
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!tab) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [tab, onClose])

  return (
    <AnimatePresence>
      {tab && (
        <motion.div
          key="sheet"
          className="fixed inset-0 z-[10001] flex items-end justify-center sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.18 }}
        >
          <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 cursor-default" style={{ background: 'var(--scrim)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }} onClick={onClose} />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="sheet-title"
            className="relative flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[32px] sm:rounded-[32px]"
            style={{ background: 'var(--sheet)', border: '1px solid var(--line)', boxShadow: '0 -20px 60px rgba(0,0,0,0.25)' }}
            initial={reduce ? false : { y: '100%' }}
            animate={{ y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 36 }}
          >
                        <div className="flex shrink-0 items-center justify-between px-5 pb-1 pt-3">
              <div>
                <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-[var(--line-strong)]" aria-hidden />
                <h2 id="sheet-title" className="display text-xl font-bold" style={{ color: 'var(--ink)' }}>
                  {TITLES[tab].title}
                </h2>
              </div>
              <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="flex size-11 items-center justify-center rounded-full transition-all hover:bg-[var(--surface-3)] active:scale-95" style={{ background: 'var(--surface-2)', color: 'var(--ink)' }}>
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <div className="overflow-y-auto px-5 pt-2" style={{ paddingBottom: 'max(1.5rem, calc(env(safe-area-inset-bottom) + 1rem))' }}>
              {children}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
