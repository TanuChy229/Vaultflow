import { ConnectKitButton } from 'connectkit'
import { UserRound } from 'lucide-react'
import { useAccount } from 'wagmi'
import { useVaultNetwork } from '@/vaultflow/network'
import { shortAddress } from '@/vaultflow/format'
import { Avatar } from './Avatar'
import { Logo } from './Logo'
import { NetworkSwitch } from './NetworkSwitch'
import { ThemeToggle } from './ThemeToggle'
import { darkGlass } from './ui'

/** Glowing network indicator shown under the wordmark. */
function NetworkIndicator() {
  const { network } = useVaultNetwork()
  const color = network.isMainnet ? 'var(--accent-hover)' : 'var(--warn)'
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[color:var(--ink-2)]">
      <span className="relative flex size-2" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:animate-none" style={{ background: color }} />
        <span className="relative inline-flex size-2 rounded-full" style={{ background: color }} />
      </span>
      {network.name} <span className="mono font-normal text-[color:var(--muted)]">{network.chainId}</span>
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
          className="group flex min-h-11 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[color:var(--ink)] transition-all hover:bg-[var(--surface-3)] active:scale-95"
          style={darkGlass}
        >
          {isConnected && address ? (
            <>
              <Avatar address={address} size={36} ring />
              <span className="flex flex-col items-start leading-tight">
                <span className="mono text-xs font-medium">{shortAddress(address)}</span>
                <span className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: 'var(--success)' }}>
                  <span className="size-1.5 rounded-full" style={{ background: 'var(--success)' }} aria-hidden /> Connected
                </span>
              </span>
            </>
          ) : (
            <>
              <span className="flex size-9 items-center justify-center rounded-full" style={{ background: 'var(--surface-3)' }}>
                <UserRound className="size-[18px]" aria-hidden />
              </span>
              <span className="text-xs font-semibold">Connect</span>
            </>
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
        <Logo subtitle={<NetworkIndicator />} />
        <div className="flex shrink-0 items-center gap-1.5">
          <ThemeToggle />
          <ProfileButton />
        </div>
      </div>
      <NetworkSwitch tone="dark" />
    </header>
  )
}
