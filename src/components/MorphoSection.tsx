import { useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, ChevronLeft, ExternalLink, Loader2, RefreshCw, ShieldAlert } from 'lucide-react'
import type { VaultData } from '@/hooks/useVaultData'
import { type MorphoVaultInfo } from '@/morpho/api'
import { morphoSupported, useMorphoChoice, useMorphoPosition, useMorphoVaults } from '@/morpho/hooks'
import { buildAddressExplorerUrl } from '@/onchain-facts'
import { fmtExact, fmtToken } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { ActionSheet, type SheetKey } from './ActionSheet'
import { MorphoPanel } from './MorphoPanel'
import { glass, gradients, shadows } from './ui'

const pct = (n: number) => `${(n * 100).toFixed(2)}%`
const usd = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toFixed(0)}`)

function VaultRow({ vault, onSelect }: { vault: MorphoVaultInfo; onSelect: () => void }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl p-3" style={glass.inner}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold" style={{ color: 'var(--ink)' }}>
          {vault.name}
        </p>
        <p className="truncate text-[11px] tabular-nums" style={{ color: 'var(--muted)' }}>
          {vault.curators[0] ?? 'Unknown curator'} · TVL {usd(vault.tvlUsd)} · {pct(vault.netApy)} APY
        </p>
      </div>
      <button type="button" onClick={onSelect} className="min-h-11 shrink-0 rounded-xl px-4 text-xs font-semibold transition-all hover:brightness-110 active:scale-95" style={{ background: gradients.brand, color: 'var(--accent-ink)' }}>
        Select
      </button>
    </li>
  )
}

/** Earn with an external Morpho vault. Vault addresses come from Morpho's API and are chosen by you; nothing is preselected. */
export function MorphoSection({ network, data }: { network: VaultNetwork; data: VaultData }) {
  const supported = morphoSupported(network)
  const vaults = useMorphoVaults(network)
  const { choice, setChoice } = useMorphoChoice(network)
  const selected = vaults.data?.find((v) => v.address === choice)
  const position = useMorphoPosition(network, selected)
  const [sheet, setSheet] = useState<SheetKey | null>(null)
  const [showAll, setShowAll] = useState(false)

  const title = (
    <div className="flex items-start justify-between gap-2">
      <div>
        <h2 className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>
          Earn with Morpho
        </h2>
        <p className="text-xs" style={{ color: 'var(--muted)' }}>
          External vault · third-party curator
        </p>
      </div>
      <span className="rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: 'var(--accent-soft)', color: 'var(--accent-hover)' }}>
        {network.name}
      </span>
    </div>
  )

  if (!supported) {
    return (
      <section className="rounded-[28px] p-5" style={{ ...glass.card }} aria-labelledby="morpho-title">
        {title}
        <p className="mt-3 text-sm text-pretty" style={{ color: 'var(--muted)' }}>
          Morpho vaults are live on Arc Mainnet. Switch to Mainnet to use them. They are not available on Arc Testnet.
        </p>
      </section>
    )
  }

  return (
    <section className="rounded-[28px] p-5" style={{ ...glass.card }} aria-labelledby="morpho-title">
      {title}

      {vaults.isPending && (
        <p className="mt-4 flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}>
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading vaults from Morpho…
        </p>
      )}

      {vaults.isError && (
        <div className="mt-4 rounded-2xl p-3 text-sm" style={{ ...glass.inner, color: 'var(--danger)' }}>
          Could not load Morpho vaults.{' '}
          <button type="button" onClick={() => void vaults.refetch()} className="font-semibold underline">
            Try again
          </button>
        </div>
      )}

      {vaults.data && !selected && (
        <>
          {choice && <p className="mt-3 text-xs" style={{ color: 'var(--warn)' }}>Your previously selected vault is no longer listed. Choose another.</p>}
          <p className="mt-3 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
            Choose a USDC vault. Morpho lists these; VaultFlow has not audited them and does not run them.
          </p>
          {vaults.data.length === 0 ? (
            <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>No USDC vaults are listed right now.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {(showAll ? vaults.data : vaults.data.slice(0, 6)).map((v) => (
                <VaultRow key={v.address} vault={v} onSelect={() => setChoice(v.address)} />
              ))}
            </ul>
          )}
          {vaults.data.length > 6 && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 flex min-h-11 w-full items-center justify-center rounded-xl text-xs font-semibold transition-colors hover:bg-[var(--surface-3)]" style={{ color: 'var(--accent)' }}>
              {showAll ? 'Show fewer vaults' : `Show all ${vaults.data.length} vaults`}
            </button>
          )}
        </>
      )}

      {selected && (
        <>
          <button
            type="button"
            onClick={() => setChoice(undefined)}
            className="mt-3 -ml-2 flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-semibold transition-colors hover:bg-[var(--surface-3)] active:scale-[0.98]"
            style={{ color: 'var(--accent)' }}
          >
            <ChevronLeft className="size-4" aria-hidden /> All vaults
          </button>
          <div className="mt-4 rounded-2xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--ink)' }}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{selected.name}</p>
                <p className="truncate text-[11px] text-[color:var(--muted)]">{selected.curators[0] ?? 'Unknown curator'}</p>
              </div>
              <p className="text-right text-sm font-bold tabular-nums" style={{ color: 'var(--success)' }}>
                {pct(selected.netApy)} <span className="text-[10px] font-medium text-[color:var(--muted)]">APY</span>
              </p>
            </div>
            <p className="mt-3 text-[11px] uppercase tracking-wider text-[color:var(--muted)]">Your position</p>
            <p className="display text-3xl font-bold tabular-nums">
              {!data.address ? '—' : position.loading ? '…' : position.assets !== undefined ? fmtExact(position.assets, network.usdcDecimals) : '—'}{' '}
              <span className="text-base font-medium text-[color:var(--muted)]">USDC</span>
            </p>
            {position.error && <p className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>{position.error}</p>}
            <p className="mt-2 text-[11px] tabular-nums text-[color:var(--muted)]">
              Vault TVL {usd(selected.tvlUsd)} · withdrawable now about {fmtToken(selected.liquidity, selected.assetDecimals)} USDC
            </p>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setSheet('morpho-deposit')} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.97]" style={{ background: gradients.deposit, color: 'var(--accent-ink)', boxShadow: shadows.deposit }}>
              <ArrowDownToLine className="size-4" aria-hidden /> Deposit
            </button>
            <button
              type="button"
              disabled={!data.address || (position.assets ?? 0n) === 0n}
              onClick={() => setSheet('morpho-withdraw')}
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-semibold transition-all hover:bg-[var(--surface-3)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--ink)' }}
            >
              <ArrowUpFromLine className="size-4" aria-hidden /> Withdraw
            </button>
          </div>
          {!data.address && <p className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>Connect your wallet to deposit or withdraw.</p>}
          {data.address && (position.assets ?? 0n) === 0n && !position.loading && <p className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>Withdraw unlocks after your first deposit.</p>}

          <div className="mt-3 flex items-start gap-2 rounded-2xl p-3 text-[11px] text-pretty" style={{ ...glass.inner, color: 'var(--warn)' }}>
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              External vault, not run or audited by VaultFlow. Its curator{selected.curators.length > 0 ? ` (${selected.curators.join(', ')})` : ''} decides where funds are lent. Risks: smart contract, borrower, curator and liquidity risk. Withdrawals
              need free liquidity in the vault. Yield is variable and not guaranteed.
            </span>
          </div>

          <div className="mt-2 flex items-center justify-between text-xs">
            <a href={buildAddressExplorerUrl(network.chainId, selected.address)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1 font-semibold" style={{ color: 'var(--accent-hover)' }}>
              Vault contract <ExternalLink className="size-3" aria-hidden />
            </a>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => position.refetch()} aria-label="Refresh position" className="inline-flex min-h-9 items-center gap-1 font-semibold" style={{ color: 'var(--muted)' }}>
                <RefreshCw className="size-3" aria-hidden /> Refresh
              </button>
              <button type="button" onClick={() => setChoice(undefined)} className="min-h-9 font-semibold" style={{ color: 'var(--muted)' }}>
                Change vault
              </button>
            </div>
          </div>
        </>
      )}

      <ActionSheet tab={selected ? sheet : null} onClose={() => setSheet(null)}>
        {selected && sheet === 'morpho-deposit' && <MorphoPanel mode="deposit" network={network} data={data} vault={selected} position={position} />}
        {selected && sheet === 'morpho-withdraw' && <MorphoPanel mode="withdraw" network={network} data={data} vault={selected} position={position} />}
      </ActionSheet>
    </section>
  )
}
