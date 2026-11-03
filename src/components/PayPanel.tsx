import { useState } from 'react'
import { bytesToHex, erc20Abi, zeroHash, getAddress, isAddress, keccak256, stringToBytes, zeroAddress, type Hex } from 'viem'
import { usePublicClient, useReadContract, useWriteContract } from 'wagmi'
import { Dices, ShieldAlert } from 'lucide-react'
import { parseAmount } from '@/onchain-money'
import { useTxFlow, type TxStep } from '@/hooks/useTxFlow'
import type { VaultData } from '@/hooks/useVaultData'
import type { VaultNetwork } from '@/vaultflow/network'
import { MAX_PAY_MEMO_BYTES, vaultFlowPayAbi } from '@/vaultflow/payAbi'
import { AmountField } from './AmountField'
import { FeeEstimate } from './FeeEstimate'
import { TxButton } from './TxButton'
import { TxStatus } from './TxStatus'
import { glass } from './ui'

const ZERO_ID = zeroHash
const UINT96_MAX = (1n << 96n) - 1n

interface Props {
  network: VaultNetwork
  data: VaultData
  initialTo?: string
  initialAmount?: string
}

function parseOrUndefined(chainId: number, value: string): bigint | undefined {
  if (!value || value === '.') return undefined
  try {
    return parseAmount(chainId, value).raw
  } catch {
    return undefined
  }
}

/** Empty means "no invoice". A full 0x… bytes32 is used as is. Any other text is hashed with keccak256. */
export function toInvoiceId(input: string): Hex {
  const value = input.trim()
  if (!value) return ZERO_ID
  if (/^0x[0-9a-fA-F]{64}$/.test(value)) return value as Hex
  return keccak256(stringToBytes(value))
}

function randomInvoiceId(): Hex {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return bytesToHex(bytes)
}

export function PayPanel({ network, data, initialTo = '', initialAmount = '' }: Props) {
  const { chainId, usdc, pay, vault } = network
  const [to, setTo] = useState(initialTo)
  const [amount, setAmount] = useState(initialAmount)
  const [invoice, setInvoice] = useState('')
  const [memo, setMemo] = useState('')
  const client = usePublicClient({ chainId })
  const { writeContractAsync } = useWriteContract()
  const tx = useTxFlow(chainId, () => {
    setAmount('')
    setInvoice('')
    setMemo('')
  })

  const raw = parseOrUndefined(chainId, amount)
  const invoiceId = toInvoiceId(invoice)
  const hasInvoice = invoiceId !== ZERO_ID
  const memoBytes = new TextEncoder().encode(memo).length
  const recipient = isAddress(to) ? getAddress(to) : undefined
  const account = data.address

  const allowance = useReadContract({
    chainId,
    address: usdc,
    abi: erc20Abi,
    functionName: 'allowance',
    args: account && pay ? [account, pay] : undefined,
    query: { enabled: Boolean(account && pay), refetchInterval: 8_000 },
  })
  const alreadyPaid = useReadContract({
    chainId,
    address: pay,
    abi: vaultFlowPayAbi,
    functionName: 'isPaid',
    args: account && recipient && hasInvoice ? [account, recipient, invoiceId] : undefined,
    query: { enabled: Boolean(pay && account && recipient && hasInvoice), refetchInterval: 8_000 },
  })

  const needsApproval = raw !== undefined && (allowance.data ?? 0n) < raw
  const unavailable = pay ? undefined : network.payOffReason

  let blocked: string | undefined
  if (!to) blocked = 'Enter a recipient'
  else if (!recipient) blocked = 'Invalid address'
  else if (recipient === zeroAddress) blocked = 'Cannot pay the zero address'
  else if (recipient === account) blocked = 'Cannot pay yourself'
  else if (recipient === usdc || recipient === pay || (vault && recipient === vault)) blocked = 'That is a contract address, not a recipient'
  else if (raw === undefined || raw === 0n) blocked = 'Enter an amount'
  else if (raw > UINT96_MAX) blocked = 'Amount too large'
  else if (data.walletUsdc !== undefined && raw > data.walletUsdc) blocked = 'Insufficient wallet balance'
  else if (memoBytes > MAX_PAY_MEMO_BYTES) blocked = 'Memo too long'
  else if (alreadyPaid.data === true) blocked = 'You already paid this invoice'

  const submit = () => {
    if (!client || !pay || !account || !recipient || raw === undefined) return
    const steps: TxStep[] = []
    // Approve exactly the payment amount (never unlimited). The contract pulls it all, so no allowance is left over.
    if (needsApproval) {
      steps.push({
        label: 'Approve USDC',
        amount: raw,
        send: async () => {
          const { request } = await client.simulateContract({ account, address: usdc, abi: erc20Abi, functionName: 'approve', args: [pay, raw] })
          return writeContractAsync(request)
        },
      })
    }
    steps.push({
      label: 'Pay',
      amount: raw,
      send: async () => {
        const { request } = await client.simulateContract({ account, address: pay, abi: vaultFlowPayAbi, functionName: 'pay', args: [recipient, raw, invoiceId, memo.trim()] })
        return writeContractAsync(request)
      },
    })
    void tx.run(steps, 'Payment confirmed')
  }

  const off = Boolean(unavailable)
  return (
    <div className="space-y-3">
      {unavailable && (
        <div className="flex items-start gap-2 rounded-2xl p-3 text-xs text-pretty" style={{ ...glass.inner, color: 'var(--warn)' }}>
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <span>
            {unavailable} Plain Send from your wallet still works.
          </span>
        </div>
      )}

      <div className="rounded-2xl p-4" style={glass.inner}>
        <label htmlFor="pay-to" className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          Recipient address
        </label>
        <input
          id="pay-to"
          value={to}
          onChange={(e) => setTo(e.target.value.trim())}
          placeholder="0x…"
          spellCheck={false}
          autoComplete="off"
          disabled={off || tx.busy}
          className="mono mt-1 w-full bg-transparent text-base outline-none placeholder:text-[color:var(--subtle)] disabled:opacity-50 sm:text-sm"
        />
      </div>

      <AmountField id="pay-amount" value={amount} onChange={setAmount} balance={data.walletUsdc} decimals={network.usdcDecimals} balanceLabel="Wallet" disabled={off || tx.busy} />

      <div className="rounded-2xl p-4" style={glass.inner}>
        <div className="flex items-center justify-between">
          <label htmlFor="pay-invoice" className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            Invoice ID (optional)
          </label>
          <button
            type="button"
            onClick={() => setInvoice(randomInvoiceId())}
            disabled={off || tx.busy}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold disabled:opacity-50"
            style={{ color: 'var(--accent-hover)' }}
          >
            <Dices className="size-3.5" aria-hidden /> Random
          </button>
        </div>
        <input
          id="pay-invoice"
          value={invoice}
          onChange={(e) => setInvoice(e.target.value)}
          placeholder="INV-1001 or 0x… (32 bytes)"
          spellCheck={false}
          autoComplete="off"
          disabled={off || tx.busy}
          className="mt-1 w-full bg-transparent text-base outline-none placeholder:text-[color:var(--subtle)] disabled:opacity-50 sm:text-sm"
        />
        <p className="mono mt-1 truncate text-[11px]" style={{ color: 'var(--subtle)' }}>
          {hasInvoice ? `ID ${invoiceId.slice(0, 10)}…${invoiceId.slice(-6)}` : 'No invoice: a plain payment with a receipt event'}
        </p>
      </div>

      <div className="rounded-2xl p-4" style={glass.inner}>
        <label htmlFor="pay-memo" className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          Memo (public, optional)
        </label>
        <input
          id="pay-memo"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          placeholder="What is this payment for?"
          disabled={off || tx.busy}
          className="mt-1 w-full bg-transparent text-base outline-none placeholder:text-[color:var(--subtle)] disabled:opacity-50 sm:text-sm"
        />
        <p className="mt-1 text-right text-[11px] tabular-nums" style={{ color: memoBytes > MAX_PAY_MEMO_BYTES ? 'var(--danger)' : 'var(--subtle)' }}>
          {memoBytes}/{MAX_PAY_MEMO_BYTES}
        </p>
      </div>

      <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>
        Pays the recipient directly through your VaultFlowPay contract and records a public receipt. The contract holds nothing. Text
        invoice IDs are hashed (keccak256); each ID can be paid once per payer and recipient. Not independently audited.
      </p>

      <FeeEstimate
        chainId={chainId}
        enabled={!off && !blocked && Boolean(account) && Boolean(recipient) && raw !== undefined}
        id={`pay:${to}:${raw?.toString() ?? ''}:${invoiceId}:${memo}:${needsApproval ? 'approve' : 'direct'}`}
        note={needsApproval ? '(approval step only; the payment is a second transaction)' : undefined}
        estimateGas={(c) => {
          const from = account as `0x${string}`
          const amountRaw = raw ?? 0n
          const payee = getAddress(to)
          const contract = pay as `0x${string}`
          return needsApproval
            ? c.estimateContractGas({ account: from, address: usdc, abi: erc20Abi, functionName: 'approve', args: [contract, amountRaw] })
            : c.estimateContractGas({ account: from, address: contract, abi: vaultFlowPayAbi, functionName: 'pay', args: [payee, amountRaw, invoiceId, memo.trim()] })
        }}
      />

      <TxStatus state={tx.state} chainId={chainId} />
      <TxButton
        network={network}
        tone="send"
        label="Pay with receipt"
        blocked={unavailable ? 'Payment contract not live' : blocked}
        onClick={submit}
        busy={tx.busy}
        busyLabel={tx.state.step ? `${tx.state.step}…` : 'Working…'}
      />
    </div>
  )
}
