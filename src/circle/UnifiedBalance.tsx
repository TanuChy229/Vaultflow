import { useQuery } from '@tanstack/react-query'
import { ConnectKitButton } from 'connectkit'
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { isAddress } from 'viem'
import { useAccount } from 'wagmi'
import { AmountField } from '@/components/AmountField'
import { glass } from '@/components/ui'
import { parseOnchainError } from '@/vaultflow/errors'
import { fmtExact } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { adapterForChain, cctpEvmChains, chainTitle, explorerTx, findChain, getKit } from './kit'
import { useUsdcBalance } from './useUsdcBalance'

const DECIMALS = 6
const selectStyle = { background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--ink)' } as const
const primary = { background: 'var(--accent)', color: 'var(--accent-ink)' } as const

function validAmount(value: string): boolean {
  if (!/^\d*\.?\d+$/.test(value)) return false
  const [, frac = ''] = value.split('.')
  return frac.length <= DECIMALS && Number(value) > 0
}

function toRaw(value: string): bigint | undefined {
  if (!validAmount(value)) return undefined
  const [whole, frac = ''] = value.split('.')
  return BigInt(whole || '0') * 10n ** BigInt(DECIMALS) + BigInt(frac.padEnd(DECIMALS, '0') || '0')
}

/** Circle Gateway through the Unified Balance Kit: one USDC balance across chains. Deposit adds to it; spend moves it out on any chain. */
export function UnifiedBalance({ network }: { network: VaultNetwork }) {
  const { address, connector, isConnected } = useAccount()
  const testnet = !network.isMainnet
  const networkType = testnet ? 'testnet' : 'mainnet'
  const chains = useMemo(() => cctpEvmChains(testnet).filter((c) => Boolean(c.gateway)).sort((a, b) => chainTitle(a).localeCompare(chainTitle(b))), [testnet])

  const balances = useQuery({
    queryKey: ['gateway-balances', address, networkType],
    enabled: Boolean(address),
    refetchInterval: 30_000,
    retry: 1,
    queryFn: () => getKit().unifiedBalance.getBalances({ sources: { address: address as string }, networkType }),
  })
  const rows = (balances.data?.breakdown ?? []).flatMap((a) => a.breakdown).filter((r) => Number(r.confirmedBalance) > 0)

  const [depId, setDepId] = useState<string>(() => chains.find((c) => c.chainId === network.chainId)?.chain ?? chains[0]?.chain ?? '')
  const [depAmount, setDepAmount] = useState('')
  const [spendSrc, setSpendSrc] = useState<string>('')
  const [spendDst, setSpendDst] = useState<string>(() => chains.find((c) => c.chainId === network.chainId)?.chain ?? chains[0]?.chain ?? '')
  const [spendAmount, setSpendAmount] = useState('')
  const [spendTo, setSpendTo] = useState('')
  const [busy, setBusy] = useState<'deposit' | 'spend'>()
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string; href?: string }>()

  const depChain = findChain(depId)
  const depBalance = useUsdcBalance(depChain, address)
  const srcId = spendSrc || rows[0]?.chain || ''
  const srcChain = findChain(srcId)
  const srcUnified = rows.find((r) => String(r.chain) === srcId)
  const dstChain = findChain(spendDst)
  const recipient = (spendTo || address || '')

  const deposit = async () => {
    if (!connector || !depChain) return
    setBusy('deposit')
    setMessage(undefined)
    try {
      const adapter = await adapterForChain(connector, depChain)
      const res = await getKit().unifiedBalance.deposit({ from: { adapter, chain: depChain }, amount: depAmount })
      setMessage({ tone: 'ok', text: `Deposited ${res.amount} USDC from ${chainTitle(depChain)}. It appears in your unified balance after confirmation.`, href: explorerTx(depChain, res.txHash) })
      setDepAmount('')
      void balances.refetch()
      void depBalance.refetch()
    } catch (e) {
      setMessage({ tone: 'error', text: parseOnchainError(e).message })
    } finally {
      setBusy(undefined)
    }
  }

  const spend = async () => {
    if (!connector || !srcChain || !dstChain) return
    setBusy('spend')
    setMessage(undefined)
    try {
      const adapter = await adapterForChain(connector, srcChain)
      const res = await getKit().unifiedBalance.spend({
        from: { adapter, allocations: { amount: spendAmount, chain: srcChain } },
        to: { chain: dstChain, recipientAddress: recipient, useForwarder: true },
        amount: spendAmount,
      })
      setMessage({ tone: 'ok', text: `Sent ${spendAmount} USDC to ${chainTitle(dstChain)}.`, href: res.explorerUrl })
      setSpendAmount('')
      void balances.refetch()
    } catch (e) {
      setMessage({ tone: 'error', text: parseOnchainError(e).message })
    } finally {
      setBusy(undefined)
    }
  }

  const depBlocked = !depChain ? 'Choose a chain' : !validAmount(depAmount) ? 'Enter an amount' : depBalance.data !== undefined && (toRaw(depAmount) ?? 0n) > depBalance.data ? 'Insufficient USDC on this chain' : undefined
  const spendBlocked = !srcChain ? 'No unified balance to spend' : !validAmount(spendAmount) ? 'Enter an amount' : srcUnified && Number(spendAmount) > Number(srcUnified.confirmedBalance) ? 'More than your balance on that chain' : !isAddress(recipient) ? 'Enter a valid recipient' : undefined

  const connect = (
    <ConnectKitButton.Custom>
      {({ show }) => (
        <button type="button" onClick={show} className="min-h-12 w-full rounded-2xl text-sm font-semibold" style={primary}>
          Connect wallet
        </button>
      )}
    </ConnectKitButton.Custom>
  )

  return (
    <div className="space-y-3">
      <section className="rounded-[28px] p-5" style={glass.card} aria-labelledby="gw-title">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="gw-title" className="display text-lg font-bold">
              Unified balance
            </h2>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              Circle Gateway: one USDC balance across chains ({testnet ? 'testnet' : 'mainnet'}). Funds you deposit stay yours.
            </p>
          </div>
          {address && (
            <button type="button" onClick={() => void balances.refetch()} disabled={balances.isFetching} aria-label="Refresh unified balance" className="flex size-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--surface-3)]" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
              <RefreshCw className={`size-4 ${balances.isFetching ? 'animate-spin' : ''}`} aria-hidden />
            </button>
          )}
        </div>
        {!address ? (
          <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>Connect your wallet to read your unified balance.</p>
        ) : balances.isPending ? (
          <p className="mt-3 flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}>
            <Loader2 className="size-4 animate-spin" aria-hidden /> Reading from Circle Gateway…
          </p>
        ) : balances.isError ? (
          <p className="mt-3 text-sm" style={{ color: 'var(--danger)' }} role="alert">
            Could not read the unified balance: {parseOnchainError(balances.error).message}
          </p>
        ) : (
          <>
            <p className="display mt-3 text-4xl font-semibold tabular-nums">
              {balances.data.totalConfirmedBalance} <span className="text-base font-medium" style={{ color: 'var(--muted)' }}>USDC</span>
            </p>
            {rows.length === 0 ? (
              <p className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>Nothing deposited yet on {testnet ? 'testnet' : 'mainnet'}.</p>
            ) : (
              <ul className="mt-3 space-y-1.5 text-sm tabular-nums">
                {rows.map((r) => (
                  <li key={r.chain} className="flex items-center justify-between rounded-xl px-3 py-2" style={glass.inner}>
                    <span>{findChain(r.chain) ? chainTitle(findChain(r.chain)!) : r.chain}</span>
                    <span className="font-semibold">{r.confirmedBalance} USDC</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="space-y-3 rounded-[28px] p-5" style={glass.card} aria-labelledby="gw-deposit">
        <h2 id="gw-deposit" className="display text-base font-bold">Deposit to unified balance</h2>
        <label className="block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          From chain
          <select value={depId} onChange={(e) => setDepId(e.target.value)} disabled={busy !== undefined} className="mt-1 min-h-11 w-full rounded-xl px-3 text-sm" style={selectStyle}>
            {chains.map((c) => <option key={c.chain} value={c.chain}>{chainTitle(c)}</option>)}
          </select>
        </label>
        <AmountField id="gw-dep-amount" value={depAmount} onChange={setDepAmount} balance={depBalance.data} decimals={DECIMALS} balanceLabel={depChain ? chainTitle(depChain) : 'Wallet'} disabled={busy !== undefined} hideMax={!address} />
        {isConnected ? (
          <button type="button" onClick={() => void deposit()} disabled={busy !== undefined || Boolean(depBlocked)} className="min-h-12 w-full rounded-2xl text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40" style={primary}>
            {busy === 'deposit' ? 'Depositing…' : (depBlocked ?? `Deposit ${depAmount} USDC`)}
          </button>
        ) : connect}
        {depBalance.data !== undefined && depChain && (
          <p className="text-center text-[11px] tabular-nums" style={{ color: 'var(--subtle)' }}>Your USDC on {chainTitle(depChain)}: {fmtExact(depBalance.data, DECIMALS)}</p>
        )}
      </section>

      <section className="space-y-3 rounded-[28px] p-5" style={glass.card} aria-labelledby="gw-spend">
        <h2 id="gw-spend" className="display text-base font-bold">Spend from unified balance</h2>
        {rows.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--muted)' }}>Deposit first. Once your balance shows above, you can send it to any supported chain.</p>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                Take from
                <select value={srcId} onChange={(e) => setSpendSrc(e.target.value)} disabled={busy !== undefined} className="mt-1 min-h-11 w-full rounded-xl px-3 text-sm" style={selectStyle}>
                  {rows.map((r) => <option key={r.chain} value={r.chain}>{findChain(r.chain) ? chainTitle(findChain(r.chain)!) : r.chain} ({r.confirmedBalance})</option>)}
                </select>
              </label>
              <label className="block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                Deliver to
                <select value={spendDst} onChange={(e) => setSpendDst(e.target.value)} disabled={busy !== undefined} className="mt-1 min-h-11 w-full rounded-xl px-3 text-sm" style={selectStyle}>
                  {chains.map((c) => <option key={c.chain} value={c.chain}>{chainTitle(c)}</option>)}
                </select>
              </label>
            </div>
            <AmountField id="gw-spend-amount" value={spendAmount} onChange={setSpendAmount} balance={srcUnified ? toRaw(srcUnified.confirmedBalance) : undefined} decimals={DECIMALS} balanceLabel="Unified" disabled={busy !== undefined} />
            <div className="rounded-2xl p-4" style={glass.inner}>
              <label htmlFor="gw-recipient" className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Recipient (defaults to your wallet)</label>
              <input id="gw-recipient" value={spendTo} onChange={(e) => setSpendTo(e.target.value.trim())} placeholder={address ?? '0x…'} spellCheck={false} autoComplete="off" className="mono mt-1 w-full bg-transparent text-base outline-none placeholder:text-[color:var(--subtle)] sm:text-sm" />
            </div>
            <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>Circle's Forwarding Service delivers the USDC, so you only sign on the source chain. Fees are taken from your unified balance and shown by your wallet before you confirm.</p>
            {isConnected ? (
              <button type="button" onClick={() => void spend()} disabled={busy !== undefined || Boolean(spendBlocked)} className="min-h-12 w-full rounded-2xl text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40" style={primary}>
                {busy === 'spend' ? 'Spending…' : (spendBlocked ?? `Send ${spendAmount} USDC`)}
              </button>
            ) : connect}
          </>
        )}
      </section>

      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className="flex flex-wrap items-center gap-2 px-1 text-sm font-medium" style={{ color: message.tone === 'ok' ? 'var(--success)' : 'var(--danger)' }}>
          {message.text}
          {message.href && (
            <a href={message.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--accent-hover)' }}>
              View transaction <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
        </p>
      )}
      {network.isMainnet && <p className="px-1 text-xs" style={{ color: 'var(--warn)' }}>Mainnet moves real USDC. Start with a small amount.</p>}
    </div>
  )
}
