import { useState } from 'react'
import { erc20Abi, getAddress, isAddress, zeroAddress } from 'viem'
import { usePublicClient, useWriteContract } from 'wagmi'
import { cn } from '@/lib/cn'
import { parseAmount } from '@/onchain-money'
import { useTxFlow } from '@/hooks/useTxFlow'
import type { VaultData } from '@/hooks/useVaultData'
import { MAX_MEMO_BYTES, vaultFlowAbi } from '@/vaultflow/abi'
import type { VaultNetwork } from '@/vaultflow/network'
import { AmountField } from './AmountField'
import { FeeEstimate } from './FeeEstimate'
import { TxButton } from './TxButton'
import { TxStatus } from './TxStatus'
import { glass } from './ui'

type Source = 'wallet' | 'vault'

interface Props {
  network: VaultNetwork
  data: VaultData
  initialTo?: string
  initialAmount?: string
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

function parseOrUndefined(chainId: number, value: string): bigint | undefined {
  if (!value || value === '.') return undefined
  try {
    return parseAmount(chainId, value).raw
  } catch {
    return undefined
  }
}

export function SendPanel({ network, data, initialTo = '', initialAmount = '' }: Props) {
  const { chainId, usdc, vault } = network
  const [source, setSource] = useState<Source>('wallet')
  const [to, setTo] = useState(initialTo)
  const [amount, setAmount] = useState(initialAmount)
  const [memo, setMemo] = useState('')
  const client = usePublicClient({ chainId })
  const { writeContractAsync } = useWriteContract()
  const tx = useTxFlow(chainId, () => {
    setAmount('')
    setMemo('')
  })

  const vaultSendOn = Boolean(vault) && network.depositsEnabled && data.paused !== true
  const balance = source === 'wallet' ? data.walletUsdc : data.vaultBalance
  const raw = parseOrUndefined(chainId, amount)
  const memoBytes = new TextEncoder().encode(memo).length

  let blocked: string | undefined
  if (!to) blocked = 'Enter a recipient'
  else if (!isAddress(to)) blocked = 'Invalid address'
  else if (to === zeroAddress) blocked = 'Cannot send to the zero address'
  else if (getAddress(to) === data.address) blocked = 'Cannot send to yourself'
  else if (getAddress(to) === usdc || (vault && getAddress(to) === vault)) blocked = 'Use Deposit for the vault contract'
  else if (raw === undefined || raw === 0n) blocked = 'Enter an amount'
  else if (balance !== undefined && raw > balance) blocked = 'Insufficient balance'
  else if (source === 'vault' && !vaultSendOn) blocked = vault ? 'Vault payments are off' : 'Vault not live'
  else if (source === 'vault' && memoBytes > MAX_MEMO_BYTES) blocked = 'Note too long'

  const submit = () => {
    if (!client || !data.address || raw === undefined || !isAddress(to)) return
    const recipient = getAddress(to)
    const account = data.address
    if (source === 'wallet') {
      void tx.run(
        [
          {
            label: 'Send USDC',
            send: async () => {
              const { request } = await client.simulateContract({ account, address: usdc, abi: erc20Abi, functionName: 'transfer', args: [recipient, raw] })
              return writeContractAsync(request)
            },
          },
        ],
        'USDC sent',
      )
    } else if (vault) {
      void tx.run(
        [
          {
            label: 'Send within vault',
            send: async () => {
              const { request } = await client.simulateContract({ account, address: vault, abi: vaultFlowAbi, functionName: 'transferInVault', args: [recipient, raw, memo.trim()] })
              return writeContractAsync(request)
            },
          },
        ],
        'Sent within vault',
      )
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-2xl p-1" style={glass.pill} role="radiogroup" aria-label="Send from">
        {(['wallet', 'vault'] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={source === s}
            onClick={() => setSource(s)}
            className={cn('min-h-10 rounded-xl text-xs font-semibold transition-colors', source === s ? 'text-[color:var(--ink)]' : 'text-[color:var(--muted)]')}
            style={source === s ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : undefined}
          >
            {s === 'wallet' ? 'USDC from wallet' : 'Via my contract'}
          </button>
        ))}
      </div>

      <div className="rounded-2xl p-4" style={glass.inner}>
        <label htmlFor="send-to" className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          Recipient address
        </label>
        <input
          id="send-to"
          value={to}
          onChange={(e) => setTo(e.target.value.trim())}
          placeholder="0x…"
          spellCheck={false}
          autoComplete="off"
          className="mono mt-1 w-full bg-transparent text-base outline-none placeholder:text-[color:var(--subtle)] sm:text-sm"
        />
      </div>

      <AmountField
        id="send-amount"
        value={amount}
        onChange={setAmount}
        balance={balance}
        decimals={network.usdcDecimals}
        balanceLabel={source === 'wallet' ? 'Wallet' : 'Vault'}
        disabled={tx.busy}
      />

      {source === 'vault' && (
        <div className="rounded-2xl p-4" style={glass.inner}>
          <label htmlFor="send-memo" className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            Note (public, optional)
          </label>
          <input
            id="send-memo"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="What is this for?"
            className="mt-1 w-full bg-transparent text-base outline-none placeholder:text-[color:var(--subtle)] sm:text-sm"
          />
          <p className="mt-1 text-right text-[11px] tabular-nums" style={{ color: memoBytes > MAX_MEMO_BYTES ? 'var(--danger)' : 'var(--subtle)' }}>
            {memoBytes}/{MAX_MEMO_BYTES}
          </p>
        </div>
      )}

      <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>
        {source === 'wallet'
          ? `A direct transfer of USDC (token contract ${short(usdc)}). It does not use your VaultFlow contract. Transfers are final and cannot be reversed.`
          : vault
            ? `Pays through your VaultFlow contract ${short(vault)}: the amount moves from your vault balance to the recipient's vault balance, and they withdraw it to their wallet. You need a vault deposit first.${vaultSendOn ? '' : ` Unavailable now: ${data.paused ? 'the vault is paused.' : (network.depositsOffReason ?? 'deposits are off.')}`}`
            : `Your VaultFlow contract is not live on this network: ${network.depositsOffReason ?? 'not configured.'}`}
      </p>

      <FeeEstimate
        chainId={chainId}
        enabled={!blocked && Boolean(data.address) && isAddress(to) && raw !== undefined}
        id={`send:${source}:${to}:${raw?.toString() ?? ''}:${memo}`}
        estimateGas={(c) => {
          const recipient = getAddress(to)
          const account = data.address as `0x${string}`
          const amountRaw = raw ?? 0n
          return source === 'wallet'
            ? c.estimateContractGas({ account, address: usdc, abi: erc20Abi, functionName: 'transfer', args: [recipient, amountRaw] })
            : c.estimateContractGas({ account, address: vault as `0x${string}`, abi: vaultFlowAbi, functionName: 'transferInVault', args: [recipient, amountRaw, memo.trim()] })
        }}
      />

      <TxStatus state={tx.state} chainId={chainId} />
      <TxButton network={network} tone="send" label="Send USDC" blocked={blocked} onClick={submit} busy={tx.busy} busyLabel="Sending…" />
    </div>
  )
}
