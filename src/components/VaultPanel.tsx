import { useState } from 'react'
import { erc20Abi } from 'viem'
import { usePublicClient, useWriteContract } from 'wagmi'
import { ShieldAlert } from 'lucide-react'
import { parseAmount } from '@/onchain-money'
import { useTxFlow, type TxStep } from '@/hooks/useTxFlow'
import type { VaultData } from '@/hooks/useVaultData'
import { vaultFlowAbi } from '@/vaultflow/abi'
import { fmtToken } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { AmountField } from './AmountField'
import { FeeEstimate } from './FeeEstimate'
import { TxButton } from './TxButton'
import { TxStatus } from './TxStatus'
import { glass } from './ui'

interface Props {
  mode: 'deposit' | 'withdraw'
  network: VaultNetwork
  data: VaultData
}

function parseOrUndefined(chainId: number, value: string): bigint | undefined {
  if (!value || value === '.') return undefined
  try {
    return parseAmount(chainId, value).raw
  } catch {
    return undefined
  }
}

const min = (a: bigint, b: bigint) => (a < b ? a : b)

export function VaultPanel({ mode, network, data }: Props) {
  const { chainId, usdc, vault, usdcDecimals } = network
  const [amount, setAmount] = useState('')
  const client = usePublicClient({ chainId })
  const { writeContractAsync } = useWriteContract()
  const tx = useTxFlow(chainId, () => setAmount(''))
  const raw = parseOrUndefined(chainId, amount)
  const isDeposit = mode === 'deposit'
  const needsApproval = isDeposit && raw !== undefined && (data.allowance ?? 0n) < raw

  // Largest deposit the contract would currently accept for this account.
  const room =
    data.userCap !== undefined && data.vaultBalance !== undefined && data.totalCap !== undefined && data.totalDeposits !== undefined
      ? min(data.userCap > data.vaultBalance ? data.userCap - data.vaultBalance : 0n, data.totalCap > data.totalDeposits ? data.totalCap - data.totalDeposits : 0n)
      : undefined
  const maxDeposit = data.walletUsdc !== undefined && room !== undefined ? min(data.walletUsdc, room) : data.walletUsdc
  const balance = isDeposit ? maxDeposit : data.vaultBalance

  let unavailable: string | undefined
  if (!vault) unavailable = network.depositsOffReason
  else if (isDeposit && !network.depositsEnabled) unavailable = network.depositsOffReason
  else if (isDeposit && data.paused) unavailable = 'Deposits are paused by the vault owner. Withdrawals still work.'

  let blocked: string | undefined
  if (raw === undefined || raw === 0n) blocked = 'Enter an amount'
  else if (isDeposit && data.walletUsdc !== undefined && raw > data.walletUsdc) blocked = 'Insufficient wallet balance'
  else if (isDeposit && room !== undefined && raw > room) blocked = 'Exceeds vault deposit limit'
  else if (!isDeposit && data.vaultBalance !== undefined && raw > data.vaultBalance) blocked = 'Exceeds vault balance'

  const submit = () => {
    if (!client || !vault || !data.address || raw === undefined) return
    const account = data.address
    const steps: TxStep[] = []
    if (isDeposit) {
      // Approve exactly what is needed (never unlimited), only if the allowance is short.
      if (needsApproval) {
        steps.push({
          label: 'Approve USDC',
          amount: raw,
          send: async () => {
            const { request } = await client.simulateContract({ account, address: usdc, abi: erc20Abi, functionName: 'approve', args: [vault, raw] })
            return writeContractAsync(request)
          },
        })
      }
      steps.push({
        label: 'Deposit',
        amount: raw,
        send: async () => {
          const { request } = await client.simulateContract({ account, address: vault, abi: vaultFlowAbi, functionName: 'deposit', args: [raw] })
          return writeContractAsync(request)
        },
      })
    } else {
      steps.push({
        label: 'Withdraw',
        amount: raw,
        send: async () => {
          const { request } = await client.simulateContract({ account, address: vault, abi: vaultFlowAbi, functionName: 'withdraw', args: [raw] })
          return writeContractAsync(request)
        },
      })
    }
    void tx.run(steps, isDeposit ? 'Deposit confirmed' : 'Withdrawal confirmed')
  }

  return (
    <div className="space-y-3">
      <AmountField
        id={`${mode}-amount`}
        value={amount}
        onChange={setAmount}
        balance={balance}
        decimals={usdcDecimals}
        balanceLabel={isDeposit ? 'Max deposit' : 'In vault'}
        disabled={tx.busy || Boolean(unavailable)}
      />

      {unavailable && (
        <div className="flex items-start gap-2 rounded-2xl p-3 text-xs text-pretty" style={{ ...glass.inner, color: 'var(--warn)' }}>
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <span>{unavailable}</span>
        </div>
      )}

      {!unavailable && data.userCap !== undefined && isDeposit && (
        <p className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
          Per-account limit {fmtToken(data.userCap, usdcDecimals)} USDC. Funds stay withdrawable at any time, even if the vault is paused.
        </p>
      )}
      {!isDeposit && (
        <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>
          Withdraws USDC from the vault back to your wallet. Always available, even when deposits are paused.
        </p>
      )}

      <FeeEstimate
        chainId={chainId}
        enabled={!unavailable && !blocked && Boolean(vault) && Boolean(data.address) && raw !== undefined}
        id={`${mode}:${raw?.toString() ?? ''}:${needsApproval ? 'approve' : 'direct'}`}
        note={needsApproval ? '(approval step only; the deposit is a second transaction)' : undefined}
        estimateGas={(c) => {
          const account = data.address as `0x${string}`
          const amountRaw = raw ?? 0n
          if (isDeposit && needsApproval) {
            return c.estimateContractGas({ account, address: usdc, abi: erc20Abi, functionName: 'approve', args: [vault as `0x${string}`, amountRaw] })
          }
          return c.estimateContractGas({ account, address: vault as `0x${string}`, abi: vaultFlowAbi, functionName: isDeposit ? 'deposit' : 'withdraw', args: [amountRaw] })
        }}
      />

      <TxStatus state={tx.state} chainId={chainId} />
      <TxButton
        network={network}
        tone={isDeposit ? 'deposit' : 'withdraw'}
        label={isDeposit ? 'Deposit USDC' : 'Withdraw USDC'}
        blocked={unavailable ? (!vault ? 'Vault not live' : 'Deposits unavailable') : blocked}
        onClick={submit}
        busy={tx.busy}
        busyLabel={tx.state.step ? `${tx.state.step}…` : 'Working…'}
      />
    </div>
  )
}
