import { ArrowLeftRight, Home, Settings, User, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'

export type View = 'home' | 'transactions' | 'profile' | 'settings'

const ITEMS: { id: View; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'transactions', label: 'Activity', icon: ArrowLeftRight },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
]

/** Fixed bottom navigation sized for thumbs (56px targets) and phone safe areas. */
export function BottomNav({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 px-3 pt-2"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))', background: 'linear-gradient(180deg, rgba(243,248,252,0) 0%, rgba(243,248,252,0.92) 40%)' }}
      aria-label="Main navigation"
    >
      <ul
        className="mx-auto grid max-w-md grid-cols-4 gap-1 rounded-[24px] p-1.5"
        style={{ background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', border: '1px solid var(--border)', boxShadow: '0 12px 32px rgba(11,36,71,0.16)' }}
      >
        {ITEMS.map(({ id, label, icon: Icon }) => {
          const active = value === id
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onChange(id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-[18px] text-[11px] font-semibold transition-all duration-150 active:scale-95',
                  active ? 'text-white' : 'hover:bg-slate-100',
                )}
                style={active ? { background: 'linear-gradient(135deg, #0b2447 0%, #0f3460 100%)', boxShadow: '0 6px 14px rgba(11,36,71,0.3)' } : { color: 'var(--muted)' }}
              >
                <Icon className="size-5" style={active ? { color: 'var(--cyan-400)' } : undefined} aria-hidden />
                {label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
