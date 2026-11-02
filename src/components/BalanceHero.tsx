import { ConnectKitButton } from 'connectkit'
import { motion } from 'framer-motion'
import { AlertCircle, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ReadState } from '@/hooks/useWalletBalances'
import type { VaultData } from '@/hooks/useVaultData'
import { useWalletGuard } from '@/hooks/useWalletGuard'
import { buildAddressExplorerUrl } from '@/onchain-facts'
import { fmtExact, shortAddress } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { glass } from './ui'

/** Renders one read honestly: skeleton while loading, the error text on failure, a number only after success. */
function Reading({ state, decimals, className }: { state: ReadState; decimals: number; className?: string }): ReactNode {
  if (state.value !== undefined) return <span className={className}>{fmtExact(state.value, decimals)}</span>
  if (state.error) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--danger)' }}>
        <AlertCircle className="size-3.5 shrink-0" /> Unavailable
      </span>
    )
  }
  return <span className="inline-block h-5 w-16 animate-pulse rounded bg-slate-200/80" aria-label="Loading" />
}

export function BalanceHero({ network, data }: { network: VaultNetwork; data: VaultData }) {
  const guard = useWalletGuard(network)
  const d = network.usdcDecimals
  const { wallet } = data
  const ready = guard.isConnected && !guard.wrongChain

  // Headline = ERC-20 wallet USDC + vault ledger. The native view is the same funds, so it is never added.
  const vaultOk = !network.vault || data.vaultBalance !== undefined
  const total = wallet.erc20.value !== undefined && vaultOk ? wallet.erc20.value + (data.vaultBalance ?? 0n) : undefined
  const firstError = wallet.erc20.error ?? (network.vault ? data.vaultError : undefined)

  return (
    <section className="rounded-3xl p-5" style={glass.card} aria-label="Balance">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          Total USDC on {network.name}
        </span>
        <div className="flex items-center gap-2">
          {guard.address && (
            <a
              href={buildAddressExplorerUrl(network.chainId, guard.address)}
              target="_blank"
              rel="noopener noreferrer"
              className="mono text-[11px]"
              style={{ color: 'var(--accent-hover)' }}
            >
              {shortAddress(guard.address)}
            </a>
          )}
          {ready && (
            <button
              type="button"
              onClick={() => void data.refresh()}
              disabled={data.fetching}
              aria-label="Refresh balances"
              title="Refresh balances"
              className="flex size-9 items-center justify-center rounded-full disabled:opacity-60"
              style={glass.pill}
            >
              <RefreshCw className={`size-4 ${data.fetching ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {guard.isConnected ? (
        <div className="flex items-baseline gap-1.5">
          {ready ? (
            total !== undefined ? (
              <motion.span key={total.toString()} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className="display text-4xl font-bold tabular-nums">
                {fmtExact(total, d)}
              </motion.span>
            ) : firstError ? (
              <span className="display text-2xl font-bold" style={{ color: 'var(--subtle)' }}>
                Unavailable
              </span>
            ) : (
              <span className="inline-block h-10 w-40 animate-pulse rounded-lg bg-slate-200/80" aria-label="Loading" />
            )
          ) : (
            <span className="display text-4xl font-bold">—</span>
          )}
          <span className="text-lg font-medium" style={{ color: 'var(--subtle)' }}>
            USDC
          </span>
        </div>
      ) : (
        <div className="py-1">
          <p className="display text-2xl font-bold text-balance">Connect a wallet to see your balance</p>
          <div className="mt-3">
            <ConnectKitButton.Custom>
              {({ show, isConnecting }) => (
                <button type="button" onClick={show} disabled={isConnecting} className="min-h-11 rounded-full px-5 text-sm font-semibold text-white" style={{ background: 'var(--accent)' }}>
                  {isConnecting ? 'Connecting…' : 'Connect wallet'}
                </button>
              )}
            </ConnectKitButton.Custom>
          </div>
        </div>
      )}

      {ready && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl p-3" style={glass.inner}>
              <p className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                Wallet balance
              </p>
              <p className="mt-0.5 text-base font-semibold tabular-nums">
                <Reading state={wallet.erc20} decimals={d} />
              </p>
              <p className="text-[10px]" style={{ color: 'var(--subtle)' }}>
                USDC in your wallet
              </p>
            </div>
            <div className="rounded-2xl p-3" style={glass.inner}>
              <p className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                Vault deposit
              </p>
              <p className="mt-0.5 text-base font-semibold tabular-nums">
                {!network.vault ? (
                  <span style={{ color: 'var(--warn)' }}>Vault not live</span>
                ) : data.vaultBalance !== undefined ? (
                  fmtExact(data.vaultBalance, d)
                ) : data.vaultError ? (
                  <span className="text-xs" style={{ color: 'var(--danger)' }}>
                    Unavailable
                  </span>
                ) : (
                  <span className="inline-block h-5 w-16 animate-pulse rounded bg-slate-200/80" aria-label="Loading" />
                )}
              </p>
              <p className="text-[10px]" style={{ color: 'var(--subtle)' }}>
                Withdrawable anytime
              </p>
            </div>
          </div>

          <details className="mt-3 text-[11px]" style={{ color: 'var(--muted)' }}>
            <summary className="cursor-pointer select-none font-semibold">How your wallet balance is read</summary>
            <dl className="mt-2 space-y-1.5 tabular-nums">
              <div className="flex justify-between gap-3">
                <dt>USDC token {shortAddress(network.usdc)}, balanceOf (6 decimals)</dt>
                <dd className="font-semibold">
                  <Reading state={wallet.erc20} decimals={d} />
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Native gas token, eth_getBalance (18 decimals)</dt>
                <dd className="font-semibold">
                  <Reading state={wallet.native} decimals={18} />
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Wallet provider chain</dt>
                <dd className="font-semibold">{wallet.providerChainId ?? 'not reported'}</dd>
              </div>
            </dl>
            <p className="mt-2 text-pretty">
              Arc's gas token is USDC, so these two reads are two views of the same funds: the native balance and the USDC token balance. They are checked separately here and never added together. The total above uses the USDC token view plus your vault deposit.
            </p>
          </details>
        </>
      )}

      {ready && firstError && (
        <p className="mt-3 flex items-start gap-2 text-xs text-pretty" style={{ color: 'var(--danger)' }} role="alert">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>
            {firstError} Your funds are not affected.{' '}
            <button type="button" className="font-semibold underline" onClick={() => void data.refresh()}>
              Try again
            </button>
          </span>
        </p>
      )}
      {guard.isConnected && guard.wrongChain && (
        <p className="mt-3 text-xs" style={{ color: 'var(--warn)' }}>
          Balances hidden: switch your wallet to {network.name}.
        </p>
      )}
    </section>
  )
}
