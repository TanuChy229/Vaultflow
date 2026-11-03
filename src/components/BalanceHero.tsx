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
  const status = !guard.isConnected
    ? { text: 'Wallet disconnected', color: '#fbbf24' }
    : guard.wrongChain
      ? { text: 'Wrong network', color: '#fb7185' }
      : { text: `Connected${guard.address ? ` · ${shortAddress(guard.address)}` : ''} · ${network.name}`, color: '#34d399' }

  return (
    <section
      className="relative overflow-hidden rounded-b-[56px] rounded-t-[32px] p-5 pb-7 text-white"
      style={{ background: 'linear-gradient(150deg, #0a2470 0%, #0b2a7a 34%, #0a1a4a 70%, #060f2e 100%)', boxShadow: '0 0 0 1px rgba(34,211,238,0.35), 0 24px 56px rgba(47,123,255,0.30), inset 0 1px 0 rgba(255,255,255,0.22)' }}
      aria-label="USDC balance"
    >
      <div className="pointer-events-none absolute -right-14 -top-20 size-60 rounded-full" style={{ background: 'radial-gradient(circle, rgba(34,211,238,0.42) 0%, transparent 68%)' }} aria-hidden />
      <div className="pointer-events-none absolute -bottom-24 -left-12 size-64 rounded-full" style={{ background: 'radial-gradient(circle, rgba(168,85,247,0.34) 0%, transparent 70%)' }} aria-hidden />
      <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full opacity-30" viewBox="0 0 400 64" preserveAspectRatio="none" aria-hidden>
        <path d="M0 40 C 80 8, 160 8, 220 30 S 340 56, 400 20 L400 64 L0 64 Z" fill="url(#hero-wave)" />
        <defs>
          <linearGradient id="hero-wave" x1="0" x2="1">
            <stop offset="0" stopColor="#22d3ee" stopOpacity="0.5" />
            <stop offset="1" stopColor="#a855f7" stopOpacity="0.5" />
          </linearGradient>
        </defs>
      </svg>

      <div className="relative">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="relative flex size-12 items-center justify-center rounded-full" style={{ background: 'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.35), rgba(47,123,255,0.25) 60%)', boxShadow: '0 0 0 1px rgba(255,255,255,0.35), 0 0 26px rgba(34,211,238,0.65), 0 0 60px rgba(47,123,255,0.45)' }}>
              <TokenUSDC variant="branded" size={34} aria-hidden />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em]" style={{ color: onDark.label }}>
                Total USDC
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: status.color }}>
                <span className="size-1.5 rounded-full" style={{ background: status.color, boxShadow: `0 0 8px ${status.color}` }} aria-hidden />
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
            <p className="mt-1 text-xs text-pretty" style={{ color: onDark.hint }}>Your wallet is disconnected, so no balances are shown. Nothing here is simulated.</p>
            <ConnectKitButton.Custom>
              {({ show, isConnecting }) => (
                <button type="button" onClick={show} disabled={isConnecting} className="group mt-4 flex min-h-12 items-center gap-2 rounded-full px-6 text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.97]" style={{ background: 'linear-gradient(135deg, #2f7bff 0%, #06b6d4 55%, #10b981 100%)', boxShadow: '0 0 0 1px rgba(255,255,255,0.3), 0 10px 28px rgba(6,182,212,0.55)' }}>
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
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs" style={{ color: onDark.warn }}>
            <span>Balances hidden: your wallet is on a different network.</span>
            <button type="button" onClick={guard.switchToTarget} disabled={guard.isSwitching} className="min-h-9 rounded-full px-3 font-semibold text-white disabled:opacity-60" style={{ background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.3)' }}>
              {guard.isSwitching ? 'Switching…' : `Switch to ${network.name}`}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
