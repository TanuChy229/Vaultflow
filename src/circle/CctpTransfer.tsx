import { useQuery } from '@tanstack/react-query'
import { ConnectKitButton } from 'connectkit'
import { AlertTriangle, ArrowDownUp, CheckCircle2, ExternalLink, Loader2, RotateCcw, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { createPublicClient, erc20Abi, http, isAddress, type Address } from 'viem'
import { useAccount } from 'wagmi'
import { AmountField } from '@/components/AmountField'
import { glass } from '@/components/ui'
import { fmtExact } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { parseOnchainError } from '@/vaultflow/errors'
import { adapterForChain, cctpEvmChains, chainTitle, explorerTx, findChain, getKit } from './kit'

type Step = { name: string; state: string; txHash?: string; error?: unknown }
type BridgeResult = Awaited<ReturnType<ReturnType<typeof getKit>['bridge']>>

const DECIMALS = 6
const MAINNET_WARN_USDC = 100

function parseUsdc(value: string): bigint | undefined {
  if (!/^\d*\.?\d+$/.test(value)) return undefined
  const [whole, frac = ''] = value.split('.')
  if (frac.length > DECIMALS) return undefined
  return BigInt(whole || '0') * 10n ** BigInt(DECIMALS) + BigInt(frac.padEnd(DECIMALS, '0') || '0')
}

const selectStyle = { background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--ink)' } as const

/** USDC transfers between chains over Circle CCTP V2, signed by your own wallet. Nothing is sent until you press Transfer. */
export function CctpTransfer({ network }: { network: VaultNetwork }) {
  const { address, connector, isConnected } = useAccount()
  const testnet = !network.isMainnet
  const chains = useMemo(() => cctpEvmChains(testnet).sort((a, b) => chainTitle(a).localeCompare(chainTitle(b))), [testnet])
  const [fromId, setFromId] = useState<string>(() => chains.find((c) => c.chainId === network.chainId)?.chain ?? chains[0]?.chain ?? '')
  const [toId, setToId] = useState<string>(() => chains.find((c) => c.chainId !== network.chainId)?.chain ?? chains[1]?.chain ?? '')
  const [amount, setAmount] = useState('')
  const [recipient, setRecipient] = useState('')
  const [fast, setFast] = useState(true)
  const [forwarder, setForwarder] = useState(true)
  const [busy, setBusy] = useState(false)
  const [steps, setSteps] = useState<Step[]>([])
  const [error, setError] = useState<string>()
  const [failed, setFailed] = useState<BridgeResult>()
  const [done, setDone] = useState(false)

  const from = findChain(fromId)
  const to = findChain(toId)
  const recipientAddr = (recipient || address || '')
  const raw = parseUsdc(amount)
  const canForward = Boolean(to?.cctp?.forwarderSupported?.destination)
  const useForwarder = canForward && forwarder

  const balance = useQuery({
    queryKey: ['cctp-balance', fromId, address],
    enabled: Boolean(from?.usdcAddress && address),
    refetchInterval: 20_000,
    retry: 1,
    queryFn: async () => {
      const client = createPublicClient({ transport: http(from!.rpcEndpoints[0]) })
      return client.readContract({ address: from!.usdcAddress as Address, abi: erc20Abi, functionName: 'balanceOf', args: [address as Address] })
    },
  })

  let blocked: string | undefined
  if (!from || !to) blocked = 'Choose chains'
  else if (from.chain === to.chain) blocked = 'Pick two different chains'
  else if (raw === undefined || raw === 0n) blocked = 'Enter an amount'
  else if (balance.data !== undefined && raw > balance.data) blocked = 'Insufficient USDC on source chain'
  else if (!isAddress(recipientAddr)) blocked = 'Enter a valid recipient address'

  const estimate = useQuery({
    queryKey: ['cctp-estimate', fromId, toId, amount, fast, useForwarder, recipientAddr, address],
    enabled: Boolean(isConnected && connector && !blocked),
    retry: false,
    staleTime: 15_000,
    queryFn: async () => {
      const adapter = await adapterForChain(connector!)
      const config = { transferSpeed: fast ? ('FAST' as const) : ('SLOW' as const) }
      const kit = getKit()
      return useForwarder
        ? kit.estimateBridge({ from: { adapter, chain: from! }, to: { chain: to!, recipientAddress: recipientAddr, useForwarder: true }, amount, token: 'USDC', config })
        : kit.estimateBridge({ from: { adapter, chain: from! }, to: { adapter, chain: to!, recipientAddress: recipientAddr }, amount, token: 'USDC', config })
    },
  })

  const run = async (retry?: BridgeResult) => {
    if (!connector || !from || !to) return
    setBusy(true)
    setError(undefined)
    setDone(false)
    const kit = getKit()
    const onEvent = (payload: unknown) => {
      const p = payload as { method?: string; values?: { txHash?: string; state?: string } }
      if (!p.method) return
      const name = p.method.replace('bridge.', '')
      setSteps((prev) => [...prev.filter((s) => s.name !== name), { name, state: p.values?.state ?? 'success', txHash: p.values?.txHash }])
    }
    try {
      const adapter = await adapterForChain(connector, from)
      // Without the forwarder the wallet also signs the mint on the destination chain, so it must be able to switch there.
      kit.on('*', onEvent)
      const result = retry
        ? await kit.retryBridge(retry, { from: adapter, to: adapter })
        : useForwarder
          ? await kit.bridge({ from: { adapter, chain: from }, to: { chain: to, recipientAddress: recipientAddr, useForwarder: true }, amount, token: 'USDC', config: { transferSpeed: fast ? 'FAST' : 'SLOW' } })
          : await kit.bridge({ from: { adapter, chain: from }, to: { adapter, chain: to, recipientAddress: recipientAddr }, amount, token: 'USDC', config: { transferSpeed: fast ? 'FAST' : 'SLOW' } })
      setSteps(result.steps.map((s) => ({ name: s.name, state: s.state, txHash: s.txHash, error: s.error })))
      if (result.state === 'success') {
        setDone(true)
        setFailed(undefined)
        setAmount('')
        void balance.refetch()
      } else {
        setFailed(result)
        setError('The transfer did not finish. Your funds are safe; retry to resume from the failed step.')
      }
    } catch (e) {
      setError(parseOnchainError(e).message)
    } finally {
      kit.off('*', onEvent)
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3 rounded-[28px] p-5" style={glass.card} aria-labelledby="cctp-title">
      <div>
        <h2 id="cctp-title" className="display text-lg font-bold">
          Cross-chain USDC transfer
        </h2>
        <p className="text-xs" style={{ color: 'var(--muted)' }}>
          Circle CCTP V2: USDC is burned on the source chain and minted natively on the destination. {testnet ? 'Testnet, no real value.' : 'Mainnet, real USDC.'}
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <label className="block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          From
          <select value={fromId} onChange={(e) => setFromId(e.target.value)} disabled={busy} className="mt-1 min-h-11 w-full rounded-xl px-3 text-sm" style={selectStyle}>
            {chains.map((c) => (
              <option key={c.chain} value={c.chain}>
                {chainTitle(c)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            setFromId(toId)
            setToId(fromId)
          }}
          disabled={busy}
          aria-label="Swap source and destination"
          className="mx-auto flex size-11 items-center justify-center rounded-full transition-colors hover:bg-[var(--surface-3)] active:scale-95"
          style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', color: 'var(--ink)' }}
        >
          <ArrowDownUp className="size-4 sm:rotate-90" aria-hidden />
        </button>
        <label className="block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          To
          <select value={toId} onChange={(e) => setToId(e.target.value)} disabled={busy} className="mt-1 min-h-11 w-full rounded-xl px-3 text-sm" style={selectStyle}>
            {chains.map((c) => (
              <option key={c.chain} value={c.chain}>
                {chainTitle(c)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <AmountField id="cctp-amount" value={amount} onChange={setAmount} balance={balance.data} decimals={DECIMALS} balanceLabel={`${from ? chainTitle(from) : 'Source'}`} disabled={busy} hideMax={!address} />

      <div className="rounded-2xl p-4" style={glass.inner}>
        <label htmlFor="cctp-recipient" className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          Recipient on {to ? chainTitle(to) : 'destination'} (defaults to your wallet)
        </label>
        <input id="cctp-recipient" value={recipient} onChange={(e) => setRecipient(e.target.value.trim())} placeholder={address ?? '0x…'} spellCheck={false} autoComplete="off" disabled={busy} className="mono mt-1 w-full bg-transparent text-base outline-none placeholder:text-[color:var(--subtle)] sm:text-sm" />
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-2xl p-1" style={glass.pill} role="radiogroup" aria-label="Transfer speed">
        {[true, false].map((isFast) => (
          <button key={String(isFast)} type="button" role="radio" aria-checked={fast === isFast} onClick={() => setFast(isFast)} disabled={busy} className="min-h-10 rounded-xl text-xs font-semibold transition-colors" style={fast === isFast ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : { color: 'var(--muted)' }}>
            {isFast ? 'Fast (seconds)' : 'Standard (minutes)'}
          </button>
        ))}
      </div>

      {canForward && (
        <label className="flex min-h-11 items-center gap-2 px-1 text-xs" style={{ color: 'var(--muted)' }}>
          <input type="checkbox" checked={forwarder} onChange={(e) => setForwarder(e.target.checked)} disabled={busy} className="size-4" />
          Let Circle deliver on the destination (Forwarding Service, small extra fee). Otherwise your wallet signs the final mint.
        </label>
      )}

      <div className="rounded-2xl p-3 text-xs" style={glass.inner} aria-live="polite">
        <p className="font-semibold" style={{ color: 'var(--ink)' }}>Fees</p>
        {!isConnected ? (
          <p style={{ color: 'var(--muted)' }}>Connect your wallet to quote fees.</p>
        ) : blocked ? (
          <p style={{ color: 'var(--muted)' }}>{blocked}.</p>
        ) : estimate.isFetching ? (
          <p className="flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
            <Loader2 className="size-3 animate-spin" aria-hidden /> Quoting from Circle…
          </p>
        ) : estimate.data ? (
          <ul className="mt-1 space-y-0.5 tabular-nums" style={{ color: 'var(--ink-2)' }}>
            {estimate.data.fees.map((f, i) => (
              <li key={i}>
                {f.type}: {f.amount ?? 'unavailable'} {f.token}
              </li>
            ))}
            {estimate.data.gasFees.map((g, i) => (
              <li key={`g${i}`}>
                Network gas ({g.name}): {g.fees?.fee ?? 'unavailable'} {g.token}
              </li>
            ))}
            {estimate.data.fees.length === 0 && estimate.data.gasFees.length === 0 && <li>No fee items returned.</li>}
          </ul>
        ) : (
          <p style={{ color: 'var(--muted)' }}>Fee quote unavailable right now{estimate.error ? `: ${parseOnchainError(estimate.error).message}` : ''}. You can still transfer; your wallet shows gas before you sign.</p>
        )}
      </div>

      {network.isMainnet && (
        <p className="flex items-start gap-2 text-xs text-pretty" style={{ color: 'var(--warn)' }}>
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Mainnet transfers move real USDC and cannot be reversed.{raw !== undefined && raw > BigInt(MAINNET_WARN_USDC) * 10n ** 6n ? ` This is more than ${MAINNET_WARN_USDC} USDC; consider a small test first.` : ''}
        </p>
      )}

      {steps.length > 0 && (
        <ol className="space-y-1.5 rounded-2xl p-3 text-xs" style={glass.inner} aria-label="Transfer progress">
          {steps.map((s) => (
            <li key={s.name} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink)' }}>
                {s.state === 'success' ? <CheckCircle2 className="size-3.5" style={{ color: 'var(--success)' }} aria-hidden /> : s.state === 'error' ? <XCircle className="size-3.5" style={{ color: 'var(--danger)' }} aria-hidden /> : <Loader2 className="size-3.5 animate-spin" aria-hidden />}
                {s.name}
              </span>
              {s.txHash && from && to && (
                <a href={explorerTx(s.name === 'mint' ? to : from, s.txHash)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--accent-hover)' }}>
                  View <ExternalLink className="size-3" aria-hidden />
                </a>
              )}
            </li>
          ))}
        </ol>
      )}
      {done && (
        <p role="status" className="text-sm font-semibold" style={{ color: 'var(--success)' }}>
          Transfer complete. The USDC has been minted on {to ? chainTitle(to) : 'the destination'}.
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-pretty" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      )}

      {!isConnected ? (
        <ConnectKitButton.Custom>
          {({ show }) => (
            <button type="button" onClick={show} className="min-h-12 w-full rounded-2xl text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98]" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>
              Connect wallet
            </button>
          )}
        </ConnectKitButton.Custom>
      ) : failed ? (
        <button type="button" onClick={() => void run(failed)} disabled={busy} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>
          <RotateCcw className="size-4" aria-hidden /> {busy ? 'Resuming…' : 'Resume failed transfer'}
        </button>
      ) : (
        <button type="button" onClick={() => void run()} disabled={busy || Boolean(blocked)} className="min-h-12 w-full rounded-2xl text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>
          {busy ? 'Transferring…' : (blocked ?? `Transfer ${amount} USDC`)}
        </button>
      )}
      {balance.data !== undefined && from && (
        <p className="text-center text-[11px] tabular-nums" style={{ color: 'var(--subtle)' }}>
          Your USDC on {chainTitle(from)}: {fmtExact(balance.data, DECIMALS)}
        </p>
      )}
    </section>
  )
}
