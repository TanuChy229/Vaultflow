import { ConnectKitButton } from 'connectkit'
import { Wallet } from 'lucide-react'
import { useWalletGuard } from '@/hooks/useWalletGuard'
import { shortAddress } from '@/vaultflow/format'
import { useVaultNetwork } from '@/vaultflow/network'
import { Avatar } from './Avatar'
import { Logo } from './Logo'
import { NetworkSwitch } from './NetworkSwitch'

/** Brand row with the wallet chip, then the network switcher on its own full-width row for small screens. */
export function Header() {
  const { network } = useVaultNetwork()
  const guard = useWalletGuard(network)

  return (
    <header className="mb-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <Logo />
        <ConnectKitButton.Custom>
          {({ show, isConnecting }) =>
            guard.isConnected && guard.address ? (
              <button
                type="button"
                onClick={show}
                className="flex min-h-11 items-center gap-2 rounded-full py-1 pl-1 pr-3 transition-all hover:shadow-md active:scale-[0.97]"
                style={{ background: 'rgba(255,255,255,0.85)', border: '1px solid var(--border)', boxShadow: '0 4px 14px rgba(11,36,71,0.08)' }}
                aria-label={`Wallet ${guard.address}. Open wallet menu`}
              >
                <Avatar address={guard.address} size={34} />
                <span className="text-left leading-tight">
                  <span className="mono block text-xs font-medium" style={{ color: 'var(--ink)' }}>
                    {shortAddress(guard.address)}
                  </span>
                  <span className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: guard.wrongChain ? 'var(--danger)' : 'var(--success)' }}>
                    <span className="size-1.5 rounded-full" style={{ background: guard.wrongChain ? 'var(--danger)' : '#22c55e' }} aria-hidden />
                    {guard.wrongChain ? 'Wrong network' : 'Connected'}
                  </span>
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={show}
                disabled={isConnecting}
                className="flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white transition-all hover:brightness-110 active:scale-[0.97] disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg, #0b2447 0%, #0e7490 100%)', boxShadow: '0 6px 16px rgba(11,36,71,0.28)' }}
              >
                <Wallet className="size-4" aria-hidden /> {isConnecting ? 'Connecting…' : 'Connect'}
              </button>
            )
          }
        </ConnectKitButton.Custom>
      </div>
      <NetworkSwitch />
    </header>
  )
}
