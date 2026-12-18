import { Bell, CheckCircle2, ExternalLink, Loader2, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSessionTxs } from '@/hooks/sessionTxs'
import { buildTxExplorerUrl } from '@/onchain-facts'
import { shortAddress } from '@/vaultflow/format'
import { darkGlass, glass } from './ui'

/**
 * Notifications are the transactions you submitted in this browser session, with their real status.
 * Nothing is invented: with no activity the list says so.
 */
export function NotificationBell() {
  const txs = useSessionTxs()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const attention = txs.filter((t) => t.status !== 'confirmed').length

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={attention ? `Notifications, ${attention} need attention` : 'Notifications'}
        aria-expanded={open}
        className="relative flex size-11 items-center justify-center rounded-full text-[color:var(--ink)] transition-all hover:bg-[var(--surface-3)] active:scale-95"
        style={darkGlass}
      >
        <Bell className="size-[18px]" aria-hidden />
        {attention > 0 && <span className="absolute right-2.5 top-2.5 size-2 rounded-full" style={{ background: 'var(--warn)', boxShadow: '0 0 0 2px var(--bg-solid, transparent)' }} aria-hidden />}
      </button>

      {open && (
        <div role="dialog" aria-label="Notifications" className="absolute right-0 z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-3xl p-3" style={{ ...glass.card, background: 'var(--sheet)' }}>
          <p className="px-1 pb-2 text-sm font-semibold">Notifications</p>
          {txs.length === 0 ? (
            <p className="px-1 pb-1 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
              No transactions from this session yet. Transactions you send appear here with their live status.
            </p>
          ) : (
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {txs.map((t) => (
                <li key={t.hash}>
                  <a href={buildTxExplorerUrl(t.chainId, t.hash)} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-[var(--surface-3)]" style={glass.inner}>
                    {t.status === 'pending' ? (
                      <Loader2 className="size-4 shrink-0 animate-spin" style={{ color: 'var(--warn)' }} aria-hidden />
                    ) : t.status === 'confirmed' ? (
                      <CheckCircle2 className="size-4 shrink-0" style={{ color: 'var(--success)' }} aria-hidden />
                    ) : (
                      <XCircle className="size-4 shrink-0" style={{ color: 'var(--danger)' }} aria-hidden />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{t.label}</span>
                      <span className="mono block text-[11px]" style={{ color: 'var(--muted)' }}>
                        {t.status === 'pending' ? 'Pending' : t.status === 'confirmed' ? 'Confirmed' : 'Failed'} · {shortAddress(t.hash)}
                      </span>
                    </span>
                    <ExternalLink className="size-3.5 shrink-0" style={{ color: 'var(--muted)' }} aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
