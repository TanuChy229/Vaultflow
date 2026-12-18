import { ConnectKitButton } from 'connectkit'
import { UserRound } from 'lucide-react'
import { useAccount } from 'wagmi'
import { Avatar } from './Avatar'
import { Logo } from './Logo'
import { NotificationBell } from './NotificationBell'
import { NetworkSwitch } from './NetworkSwitch'
import { ThemeToggle } from './ThemeToggle'
import { darkGlass } from './ui'

/** "Built on Arc" badge shown under the wordmark. */
function ArcBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide" style={{ background: 'var(--accent-soft)', color: 'var(--accent-hover)', border: '1px solid var(--line)' }}>
      <span className="size-1.5 rounded-full" style={{ background: 'var(--accent-hover)', boxShadow: '0 0 8px var(--accent-hover)' }} aria-hidden />
      Built on Arc
    </span>
  )
}

/** Circular wallet-profile button: your avatar when connected, a user icon when not. */
function ProfileButton() {
  const { address, isConnected } = useAccount()
  return (
    <ConnectKitButton.Custom>
      {({ show }) => (
        <button
          type="button"
          onClick={show}
          aria-label={isConnected ? 'Open wallet menu' : 'Connect wallet'}
          className="relative flex size-11 items-center justify-center rounded-full text-[color:var(--ink)] transition-all hover:bg-[var(--surface-3)] active:scale-95"
          style={darkGlass}
        >
          {isConnected && address ? (
            <>
              <Avatar address={address} size={34} ring />
              <span className="absolute bottom-1 right-1 size-2.5 rounded-full" style={{ background: 'var(--success)', boxShadow: '0 0 0 2px var(--sheet)' }} aria-hidden />
            </>
          ) : (
            <UserRound className="size-[18px]" aria-hidden />
          )}
        </button>
      )}
    </ConnectKitButton.Custom>
  )
}

export function Header() {
  return (
    <header className="mb-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Logo subtitle={<ArcBadge />} />
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <NotificationBell />
          <ProfileButton />
        </div>
      </div>
      <NetworkSwitch tone="dark" />
    </header>
  )
}
