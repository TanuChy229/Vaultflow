import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import type { Tab } from './ActionBar'

const TITLES: Record<Tab, { title: string; strip: string }> = {
  send: { title: 'Send USDC', strip: 'linear-gradient(90deg, #3b82ff, #22d3ee)' },
  receive: { title: 'Receive USDC', strip: 'linear-gradient(90deg, #10b981, #22d3ee)' },
  deposit: { title: 'Deposit to vault', strip: 'linear-gradient(90deg, #a855f7, #3b82ff)' },
  withdraw: { title: 'Withdraw from vault', strip: 'linear-gradient(90deg, #f4511e, #fbbf24)' },
}

/** Bottom sheet holding the real transaction forms. Closes on Escape, backdrop tap, or the close button. */
export function ActionSheet({ tab, onClose, children }: { tab: Tab | null; onClose: () => void; children: ReactNode }) {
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
          <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 cursor-default" style={{ background: 'rgba(2,8,23,0.7)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }} onClick={onClose} />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="sheet-title"
            className="relative flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[32px] sm:rounded-[32px]"
            style={{ background: 'rgba(255,255,255,0.98)', boxShadow: '0 -20px 60px rgba(2,8,23,0.55)' }}
            initial={reduce ? false : { y: '100%' }}
            animate={{ y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 36 }}
          >
            <div className="h-1.5 shrink-0" style={{ background: TITLES[tab].strip }} aria-hidden />
            <div className="flex shrink-0 items-center justify-between px-5 pb-1 pt-3">
              <div>
                <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-black/10" aria-hidden />
                <h2 id="sheet-title" className="display text-xl font-bold" style={{ color: 'var(--navy-800)' }}>
                  {TITLES[tab].title}
                </h2>
              </div>
              <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="flex size-11 items-center justify-center rounded-full transition-all hover:bg-slate-100 active:scale-95" style={{ background: 'rgba(11,36,71,0.06)' }}>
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
