import { ConnectKitButton } from 'connectkit'
import { motion } from 'framer-motion'
import { TokenUSDC } from '@web3icons/react'
import { AlertCircle, RefreshCw, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ReadState } from '@/hooks/useWalletBalances'
import type { VaultData } from '@/hooks/useVaultData'
import { useWalletGuard } from '@/hooks/useWalletGuard'
import { fmtExact, shortAddress } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'

const onDark = {
  label: 'var(--muted)',
  hint: 'var(--muted)',
  tile: { background: 'var(--surface)', border: '1px solid var(--line)' },
  error: 'var(--danger)',
  warn: 'var(--warn)',
}

/** One read, honestly: skeleton while loading, an error on failure, a number only after success. */
function Reading({ state, decimals }: { state: ReadState; decimals: number }): ReactNode {
  if (state.value !== undefined) return <span>{fmtExact(state.value, decimals)}</span>
  if (state.error) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: onDark.error }}>
        <AlertCircle className="size-3.5 shrink-0" /> Unavailable
      </span>
    )
  }
  return <span className="inline-block h-5 w-16 animate-pulse rounded bg-[var(--skeleton)]" aria-label="Loading" />
}

export interface TreasuryExtra {
  /** Where the extra USDC sits, e.g. the Morpho vault name. */
  label: string
  value?: bigint
  /** Still loading or failed: the total is withheld rather than shown partial. */
  pending: boolean
  error?: string
}

export function BalanceHero({ network, data, extra }: { network: VaultNetwork; data: VaultData; extra?: TreasuryExtra }) {
  const guard = useWalletGuard(network)
  const d = network.usdcDecimals
  const { wallet } = data
  const ready = guard.isConnected && !guard.wrongChain

  // Headline = USDC token balance + vault ledger. The native view is the same funds, so it is never added.
  const vaultOk = !network.vault || data.vaultBalance !== undefined
  const total = wallet.erc20.value !== undefined && vaultOk && !extra?.pending ? wallet.erc20.value + (data.vaultBalance ?? 0n) + (extra?.value ?? 0n) : undefined
  const firstError = wallet.erc20.error ?? (network.vault ? data.vaultError : undefined) ?? extra?.error
  const status = !guard.isConnected
    ? { text: 'Wallet disconnected', color: 'var(--warn)' }
    : guard.wrongChain
      ? { text: 'Wrong network', color: 'var(--danger)' }
      : { text: `Connected${guard.address ? ` · ${shortAddress(guard.address)}` : ''} · ${network.name}`, color: 'var(--success)' }

  return (
    <section
      className="relative overflow-hidden rounded-[28px] p-5 text-[color:var(--ink)]"
      style={{ background: 'linear-gradient(180deg, var(--surface-2) 0%, var(--surface) 100%)', border: '1px solid var(--line)', boxShadow: 'var(--card-shadow)' }}
      aria-label="USDC balance"
    >
      <div className="relative">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="relative flex size-11 items-center justify-center rounded-full" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
              <TokenUSDC variant="branded" size={30} aria-hidden />
            </span>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: onDark.label }}>
                Total USDC treasury
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium" style={{ color: status.color }}>
                <span className="size-1.5 rounded-full" style={{ background: status.color }} aria-hidden />
                {status.text}
              </p>
            </div>
          </div>
          {ready && (
            <button
              type="button"
              onClick={() => void data.refresh()}
              disabled={data.fetching}
              aria-label="Refresh balances"
              title="Refresh balances"
              className="flex size-11 items-center justify-center rounded-full transition-all hover:bg-[var(--skeleton)] active:scale-95 disabled:opacity-60"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}
            >
              <RefreshCw className={`size-4 ${data.fetching ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>

        {guard.isConnected ? (
          <div className="mt-3 flex items-baseline gap-2">
            {ready ? (
              total !== undefined ? (
                <motion.span key={total.toString()} initial={{ opacity: 0.5, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="display text-[40px] font-semibold leading-none tabular-nums min-[380px]:text-5xl">
                  {fmtExact(total, d)}
                </motion.span>
              ) : firstError ? (
                <span className="display text-2xl font-bold" style={{ color: onDark.hint }}>
                  Unavailable
                </span>
              ) : (
                <span className="inline-block h-11 w-44 animate-pulse rounded-xl bg-[var(--skeleton)]" aria-label="Loading" />
              )
            ) : (
              <span className="display text-5xl font-bold leading-none">—</span>
            )}
            <span className="text-base font-semibold" style={{ color: onDark.label }}>
              USDC
            </span>
          </div>
        ) : (
          <div className="mt-3">
            <p className="display text-2xl font-bold text-balance">Connect a wallet to see your balance</p>
            <p className="mt-1 text-xs text-pretty" style={{ color: onDark.hint }}>Your wallet is disconnected, so no balances are shown. Nothing here is simulated.</p>
            <ConnectKitButton.Custom>
              {({ show, isConnecting }) => (
                <button type="button" onClick={show} disabled={isConnecting} className="mt-4 flex min-h-12 items-center gap-2 rounded-full px-6 text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.97]" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>
                  <Wallet className="size-4" aria-hidden /> {isConnecting ? 'Connecting…' : 'Connect wallet'}
                </button>
              )}
            </ConnectKitButton.Custom>
          </div>
        )}

        {ready && (
          <>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl p-3" style={onDark.tile}>
                <p className="text-[11px] font-semibold" style={{ color: onDark.label }}>
                  Wallet balance
                </p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  <Reading state={wallet.erc20} decimals={d} />
                </p>
                <p className="text-[10px]" style={{ color: onDark.hint }}>
                  USDC in your wallet
                </p>
              </div>
              <div className="rounded-2xl p-3" style={onDark.tile}>
                <p className="text-[11px] font-semibold" style={{ color: onDark.label }}>
                  Vault balance
                </p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {!network.vault ? (
                    <span className="text-sm" style={{ color: onDark.warn }}>
                      Vault not live
                    </span>
                  ) : data.vaultBalance !== undefined ? (
                    fmtExact(data.vaultBalance, d)
                  ) : data.vaultError ? (
                    <span className="text-xs" style={{ color: onDark.error }}>
                      Unavailable
                    </span>
                  ) : (
                    <span className="inline-block h-5 w-16 animate-pulse rounded bg-[var(--skeleton)]" aria-label="Loading" />
                  )}
                </p>
                <p className="text-[10px]" style={{ color: onDark.hint }}>
                  Deposited in VaultFlow
                </p>
              </div>
            </div>

            {extra && (
              <div className="mt-2.5 flex items-center justify-between gap-3 rounded-2xl p-3" style={onDark.tile}>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold" style={{ color: onDark.label }}>Morpho vault position</p>
                  <p className="truncate text-[10px]" style={{ color: onDark.hint }}>{extra.label}</p>
                </div>
                <p className="shrink-0 text-lg font-semibold tabular-nums">
                  {extra.value !== undefined ? fmtExact(extra.value, d) : extra.error ? <span className="text-xs" style={{ color: onDark.error }}>Unavailable</span> : <span className="inline-block h-5 w-16 animate-pulse rounded bg-[var(--skeleton)]" aria-label="Loading" />}
                </p>
              </div>
            )}

            <details className="mt-3 text-[11px]" style={{ color: onDark.label }}>
              <summary className="min-h-8 cursor-pointer select-none py-1.5 font-semibold">How your wallet balance is read</summary>
              <dl className="mt-1 space-y-1.5 tabular-nums">
                <div className="flex justify-between gap-3">
                  <dt>USDC token {shortAddress(network.usdc)}, balanceOf (6 decimals)</dt>
                  <dd className="font-semibold text-[color:var(--ink)]">
                    <Reading state={wallet.erc20} decimals={d} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Native gas token, eth_getBalance (18 decimals)</dt>
                  <dd className="font-semibold text-[color:var(--ink)]">
                    <Reading state={wallet.native} decimals={18} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Wallet provider chain</dt>
                  <dd className="font-semibold text-[color:var(--ink)]">{wallet.providerChainId ?? 'not reported'}</dd>
                </div>
              </dl>
              <p className="mt-2 text-pretty" style={{ color: onDark.hint }}>
                Arc's gas token is USDC, so these two reads are two views of the same funds. They are checked separately and never added together. The total uses the USDC token view plus your vault balance.
              </p>
            </details>
          </>
        )}

        {ready && firstError && (
          <p className="mt-3 flex items-start gap-2 text-xs text-pretty" style={{ color: onDark.error }} role="alert">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>
              {firstError} Your funds are not affected.{' '}
              <button type="button" className="min-h-8 font-semibold underline" onClick={() => void data.refresh()}>
                Try again
              </button>
            </span>
          </p>
        )}
        {guard.isConnected && guard.wrongChain && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs" style={{ color: onDark.warn }}>
            <span>Balances hidden: your wallet is on a different network.</span>
            <button type="button" onClick={guard.switchToTarget} disabled={guard.isSwitching} className="min-h-9 rounded-full px-3 font-semibold text-[color:var(--ink)] disabled:opacity-60" style={{ background: 'var(--surface-3)', border: '1px solid var(--line)' }}>
              {guard.isSwitching ? 'Switching…' : `Switch to ${network.name}`}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
