import { ConnectKitButton } from 'connectkit'
import { motion } from 'framer-motion'
import { AlertCircle, RefreshCw, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ReadState } from '@/hooks/useWalletBalances'
import type { VaultData } from '@/hooks/useVaultData'
import { useWalletGuard } from '@/hooks/useWalletGuard'
import { fmtExact, shortAddress } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { gradients } from './ui'

const onDark = {
  label: 'rgba(255,255,255,0.72)',
  hint: 'rgba(255,255,255,0.6)',
  tile: { background: 'rgba(255,255,255,0.09)', border: '1px solid rgba(255,255,255,0.16)' },
  error: '#fca5a5',
  warn: '#fcd34d',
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
  return <span className="inline-block h-5 w-16 animate-pulse rounded bg-white/20" aria-label="Loading" />
}

export function BalanceHero({ network, data }: { network: VaultNetwork; data: VaultData }) {
  const guard = useWalletGuard(network)
  const d = network.usdcDecimals
  const { wallet } = data
  const ready = guard.isConnected && !guard.wrongChain

  // Headline = USDC token balance + vault ledger. The native view is the same funds, so it is never added.
  const vaultOk = !network.vault || data.vaultBalance !== undefined
  const total = wallet.erc20.value !== undefined && vaultOk ? wallet.erc20.value + (data.vaultBalance ?? 0n) : undefined
  const firstError = wallet.erc20.error ?? (network.vault ? data.vaultError : undefined)

  return (
    <section className="relative overflow-hidden rounded-[28px] p-5 text-white" style={{ background: gradients.brand, boxShadow: '0 18px 40px rgba(11,36,71,0.32)' }} aria-label="USDC balance">
      <div className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full" style={{ background: 'radial-gradient(circle, rgba(34,211,238,0.35) 0%, transparent 70%)' }} aria-hidden />
      <div className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full" style={{ background: 'radial-gradient(circle, rgba(59,108,246,0.28) 0%, transparent 70%)' }} aria-hidden />

      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: onDark.label }}>
              Total USDC
            </p>
            <p className="text-[11px]" style={{ color: onDark.hint }}>
              {network.name}
              {guard.address ? ` · ${shortAddress(guard.address)}` : ''}
            </p>
          </div>
          {ready && (
            <button
              type="button"
              onClick={() => void data.refresh()}
              disabled={data.fetching}
              aria-label="Refresh balances"
              title="Refresh balances"
              className="flex size-11 items-center justify-center rounded-full transition-all hover:bg-white/20 active:scale-95 disabled:opacity-60"
              style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.18)' }}
            >
              <RefreshCw className={`size-4 ${data.fetching ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>

        {guard.isConnected ? (
          <div className="mt-3 flex items-baseline gap-2">
            {ready ? (
              total !== undefined ? (
                <motion.span key={total.toString()} initial={{ opacity: 0.5, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="display text-[40px] font-bold leading-none tabular-nums min-[380px]:text-5xl">
                  {fmtExact(total, d)}
                </motion.span>
              ) : firstError ? (
                <span className="display text-2xl font-bold" style={{ color: onDark.hint }}>
                  Unavailable
                </span>
              ) : (
                <span className="inline-block h-11 w-44 animate-pulse rounded-xl bg-white/20" aria-label="Loading" />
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
            <ConnectKitButton.Custom>
              {({ show, isConnecting }) => (
                <button type="button" onClick={show} disabled={isConnecting} className="mt-4 flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold transition-all hover:brightness-95 active:scale-[0.97]" style={{ color: 'var(--navy-800)' }}>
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
                    <span className="inline-block h-5 w-16 animate-pulse rounded bg-white/20" aria-label="Loading" />
                  )}
                </p>
                <p className="text-[10px]" style={{ color: onDark.hint }}>
                  Deposited in VaultFlow
                </p>
              </div>
            </div>

            <details className="mt-3 text-[11px]" style={{ color: onDark.label }}>
              <summary className="min-h-8 cursor-pointer select-none py-1.5 font-semibold">How your wallet balance is read</summary>
              <dl className="mt-1 space-y-1.5 tabular-nums">
                <div className="flex justify-between gap-3">
                  <dt>USDC token {shortAddress(network.usdc)}, balanceOf (6 decimals)</dt>
                  <dd className="font-semibold text-white">
                    <Reading state={wallet.erc20} decimals={d} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Native gas token, eth_getBalance (18 decimals)</dt>
                  <dd className="font-semibold text-white">
                    <Reading state={wallet.native} decimals={18} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Wallet provider chain</dt>
                  <dd className="font-semibold text-white">{wallet.providerChainId ?? 'not reported'}</dd>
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
          <p className="mt-3 text-xs" style={{ color: onDark.warn }}>
            Balances hidden: switch your wallet to {network.name}.
          </p>
        )}
      </div>
    </section>
  )
}
