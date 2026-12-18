import { useCallback, useState } from 'react'
import { isAddress } from 'viem'
import { useAccount } from 'wagmi'
import { createWalletAdapter } from './adapter'
import { circleChains, type CircleChain, type CircleChainId } from './chains'

export type Speed = 'FAST' | 'SLOW'

export interface StepInfo {
  name: string
  state: string
  txHash?: string
  explorerUrl?: string
}

export interface Quote {
  gas: { name: string; token: string; fee: string }[]
  fees: { type: string; token: string; amount: string }[]
}

export interface RunState {
  phase: 'idle' | 'working' | 'done' | 'failed'
  live?: string
  state?: string
  steps: StepInfo[]
  error?: string
}

/** Minimal shape of the SDK result we render. The SDK owns the real types; this is only what the UI reads. */
interface ResultLike {
  state: string
  steps?: StepInfo[]
}

async function loadKit() {
  const { AppKit } = await import('@circle-fin/app-kit')
  return new AppKit()
}

const msg = (e: unknown) => (e instanceof Error ? e.message.split('\n')[0] : 'Something went wrong')

/** Cross-chain USDC transfers with Circle CCTP V2 through App Kit. Nothing runs until the user presses a button. */
export function useCctp(isMainnet: boolean) {
  const { address, connector } = useAccount()
  const chains = circleChains(isMainnet)
  const [fromSel, setFromSel] = useState<string>()
  const [toSel, setToSel] = useState<string>()
  const [amount, setAmount] = useState('')
  const [recipient, setRecipient] = useState('')
  const [speed, setSpeed] = useState<Speed>('FAST')
  const [quote, setQuote] = useState<{ loading: boolean; data?: Quote; error?: string }>({ loading: false })
  const [run, setRun] = useState<RunState>({ phase: 'idle', steps: [] })
  const [last, setLast] = useState<unknown>()

  const from: CircleChain = chains.find((c) => c.id === fromSel) ?? chains[0]
  const to: CircleChain = chains.find((c) => c.id === toSel && c.id !== from.id) ?? chains.find((c) => c.id !== from.id) ?? chains[1]

  const amountOk = /^\d*\.?\d+$/.test(amount) && Number(amount) > 0
  const recipientOk = recipient === '' || isAddress(recipient)
  let blocked: string | undefined
  if (!address || !connector) blocked = 'Connect your wallet'
  else if (!amountOk) blocked = 'Enter an amount'
  else if (!recipientOk) blocked = 'Recipient is not a valid address'
  else if (amount.includes('.') && (amount.split('.')[1]?.length ?? 0) > 6) blocked = 'USDC has 6 decimals'

  const destination = (adapter: unknown) => ({ adapter, chain: to.id as CircleChainId, ...(recipient ? { recipientAddress: recipient } : {}) })

  const estimate = useCallback(async () => {
    if (!connector || blocked) return
    setQuote({ loading: true })
    try {
      const [kit, adapter] = await Promise.all([loadKit(), createWalletAdapter(connector)])
      const est = (await kit.estimateBridge({
        from: { adapter, chain: from.id as CircleChainId },
        to: destination(adapter) as never,
        amount,
        config: { transferSpeed: speed },
      })) as unknown as { gasFees?: { name: string; token: string; fees: { fee: string } | null }[]; fees?: { type: string; token: string; amount: string | null }[] }
      setQuote({
        loading: false,
        data: {
          gas: (est.gasFees ?? []).filter((g) => g.fees).map((g) => ({ name: g.name, token: g.token, fee: g.fees?.fee ?? '' })),
          fees: (est.fees ?? []).filter((f) => f.amount).map((f) => ({ type: f.type, token: f.token, amount: f.amount ?? '' })),
        },
      })
    } catch (e) {
      setQuote({ loading: false, error: msg(e) })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connector, blocked, from.id, to.id, amount, recipient, speed])

  const start = useCallback(async () => {
    if (!connector || blocked) return
    setRun({ phase: 'working', live: 'Waiting for your wallet', steps: [] })
    try {
      const kit = await loadKit()
      kit.on('*', (p) => setRun((r) => ({ ...r, live: String((p as { method?: string }).method ?? r.live ?? '') })))
      const adapter = await createWalletAdapter(connector, from.chain)
      const result = (await kit.bridge({
        from: { adapter, chain: from.id as CircleChainId },
        to: destination(adapter) as never,
        amount,
        config: { transferSpeed: speed },
      })) as unknown as ResultLike
      setLast({ result, adapter })
      setRun({ phase: result.state === 'success' ? 'done' : 'failed', state: result.state, steps: result.steps ?? [], error: result.state === 'success' ? undefined : 'The transfer did not finish. You can resume it from the failed step.' })
    } catch (e) {
      setRun({ phase: 'failed', steps: [], error: msg(e) })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connector, blocked, from.id, to.id, amount, recipient, speed])

  /** Resumes a transfer that stopped mid-way. Never re-runs bridge() from scratch, so funds cannot be sent twice. */
  const retry = useCallback(async () => {
    const saved = last as { result: ResultLike; adapter: unknown } | undefined
    if (!saved) return
    setRun((r) => ({ ...r, phase: 'working', live: 'Resuming', error: undefined }))
    try {
      const kit = await loadKit()
      const result = (await kit.retryBridge(saved.result as never, { from: saved.adapter, to: saved.adapter } as never)) as unknown as ResultLike
      setLast({ result, adapter: saved.adapter })
      setRun({ phase: result.state === 'success' ? 'done' : 'failed', state: result.state, steps: result.steps ?? [], error: result.state === 'success' ? undefined : 'Still not finished. Try again in a moment.' })
    } catch (e) {
      setRun((r) => ({ ...r, phase: 'failed', error: msg(e) }))
    }
  }, [last])

  const reset = () => {
    setRun({ phase: 'idle', steps: [] })
    setLast(undefined)
    setQuote({ loading: false })
  }

  return { chains, from, to, setFrom: setFromSel, setTo: setToSel, amount, setAmount, recipient, setRecipient, speed, setSpeed, quote, estimate, run, start, retry, reset, blocked, address }
}
