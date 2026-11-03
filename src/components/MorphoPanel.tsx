import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { erc20Abi } from 'viem'
import { usePublicClient, useSendTransaction, useWriteContract } from 'wagmi'
import { ShieldAlert } from 'lucide-react'
import { parseAmount } from '@/onchain-money'
import { useTxFlow, type TxStep } from '@/hooks/useTxFlow'
import type { VaultData } from '@/hooks/useVaultData'
import { morphoVaultAbi, type MorphoVaultInfo } from '@/morpho/api'
import type { MorphoPosition } from '@/morpho/hooks'
import { findApproval, withMorpho } from '@/morpho/sdk'
import { fmtToken } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { AmountField } from './AmountField'
import { TxButton } from './TxButton'
import { TxStatus } from './TxStatus'
import { glass } from './ui'

interface Props {
  mode: 'deposit' | 'withdraw'
  network: VaultNetwork
  data: VaultData
  vault: MorphoVaultInfo
  position: MorphoPosition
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
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

/** Real deposits into, and withdrawals from, an external Morpho Vault V2. Transactions are built by the Morpho SDK. */
export function MorphoPanel({ mode, network, data, vault, position }: Props) {
  const { chainId, usdcDecimals, usdc } = network
  const isDeposit = mode === 'deposit'
  const [amount, setAmount] = useState('')
  const client = usePublicClient({ chainId })
  const { writeContractAsync } = useWriteContract()
  const { sendTransactionAsync } = useSendTransaction()
  const tx = useTxFlow(chainId, () => {
    setAmount('')
    position.refetch()
  })
  const raw = parseOrUndefined(chainId, amount)
  const account = data.address

  // Withdrawing the whole position redeems all shares, so no dust is left behind.
  const redeemAll = !isDeposit && raw !== undefined && position.assets !== undefined && position.shares !== undefined && position.shares > 0n && raw === position.assets
  const maxWithdraw = position.assets !== undefined ? min(position.assets, vault.liquidity) : undefined
  const balance = isDeposit ? data.walletUsdc : maxWithdraw

  // Ask the SDK what it needs before submitting, so the button can say "Approve and deposit" honestly.
  const preview = useQuery({
    queryKey: ['morpho-preview', mode, vault.address, account, raw?.toString(), redeemAll],
    enabled: Boolean(client && account && raw && raw > 0n && (isDeposit || position.shares !== undefined)),
    retry: false,
    staleTime: 10_000,
    queryFn: async () => {
      if (!client || !account || !raw) throw new Error('Not ready')
      const v = withMorpho(client).morpho.vaultV2(vault.address, chainId)
      const vaultData = await v.getData()
      const out = isDeposit
        ? v.deposit({ amount: raw, userAddress: account, vaultData })
        : redeemAll
          ? v.redeem({ shares: position.shares ?? 0n, userAddress: account })
          : v.withdraw({ amount: raw, userAddress: account, vaultData })
      return findApproval(await out.getRequirements()) ?? null
    },
  })
  const approval = preview.data ?? undefined
  const needsApproval = Boolean(approval)

  let blocked: string | undefined
  if (raw === undefined || raw === 0n) blocked = 'Enter an amount'
  else if (isDeposit && data.walletUsdc !== undefined && raw > data.walletUsdc) blocked = 'Insufficient wallet balance'
  else if (!isDeposit && position.assets !== undefined && raw > position.assets) blocked = 'Exceeds your vault position'
  else if (!isDeposit && raw > vault.liquidity) blocked = 'Vault liquidity too low right now'
  else if (preview.isError) blocked = 'Could not prepare this transaction'
  else if (preview.isPending && preview.fetchStatus === 'fetching') blocked = 'Preparing…'

  const submit = () => {
    if (!client || !account || raw === undefined) return
    const spender = approval?.spender
    const steps: TxStep[] = []

    if (approval && spender) {
      // The SDK asks for an unlimited approval. Approve only the exact amount this transaction needs.
      steps.push({
        label: isDeposit ? 'Approve USDC' : 'Approve vault shares',
        amount: isDeposit ? raw : undefined,
        send: async () => {
          let approveAmount = raw
          if (!isDeposit) {
            const shares = position.shares ?? 0n
            if (redeemAll) approveAmount = shares
            else {
              const needed = await client.readContract({ address: vault.address, abi: morphoVaultAbi, functionName: 'previewWithdraw', args: [raw] })
              approveAmount = min(shares, (needed * 101n) / 100n + 1n)
            }
          }
          const { request } = await client.simulateContract({
            account,
            address: isDeposit ? usdc : vault.address,
            abi: erc20Abi,
            functionName: 'approve',
            args: [spender, approveAmount],
          })
          return writeContractAsync(request)
        },
      })
    }

    steps.push({
      label: isDeposit ? 'Deposit to Morpho vault' : 'Withdraw from Morpho vault',
      amount: raw,
      send: async () => {
        // Rebuild with fresh onchain state right before sending so the share-price bounds are current.
        const v = withMorpho(client).morpho.vaultV2(vault.address, chainId)
        const vaultData = await v.getData()
        const out = isDeposit
          ? v.deposit({ amount: raw, userAddress: account, vaultData })
          : redeemAll
            ? v.redeem({ shares: position.shares ?? 0n, userAddress: account })
            : v.withdraw({ amount: raw, userAddress: account, vaultData })
        if ((await out.getRequirements()).length > 0) throw new Error('The approval does not cover this transaction yet. Please try again.')
        const built = out.buildTx()
        // Dry-run first (eth_call) so a revert shows a clear error instead of burning gas.
        await client.call({ account, to: built.to, data: built.data, value: built.value })
        return sendTransactionAsync({ to: built.to, data: built.data, value: built.value, chainId })
      },
    })

    void tx.run(steps, isDeposit ? 'Deposited to Morpho vault' : 'Withdrawn from Morpho vault')
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl p-3 text-xs text-pretty" style={{ ...glass.inner, color: 'var(--muted)' }}>
        <p className="font-semibold" style={{ color: 'var(--ink)' }}>
          {vault.name}
        </p>
        <p className="mt-0.5 tabular-nums">
          Net APY {(vault.netApy * 100).toFixed(2)}% · Withdrawable now about {fmtToken(vault.liquidity, vault.assetDecimals)} {vault.assetSymbol}
        </p>
      </div>

      <AmountField
        id={`morpho-${mode}-amount`}
        value={amount}
        onChange={setAmount}
        balance={balance}
        decimals={usdcDecimals}
        balanceLabel={isDeposit ? 'Wallet' : 'In Morpho vault'}
        disabled={tx.busy}
      />

      {!isDeposit && position.assets !== undefined && position.assets > vault.liquidity && (
        <div className="flex items-start gap-2 rounded-2xl p-3 text-xs text-pretty" style={{ ...glass.inner, color: 'var(--warn)' }}>
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <span>Only part of your position can be withdrawn right now because the vault lends most funds out. The rest becomes available as borrowers repay.</span>
        </div>
      )}

      <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>
        {isDeposit
          ? 'Your USDC earns yield in an external vault run by a third-party curator. It leaves your VaultFlow wallet balance and is not held by VaultFlow.'
          : 'Withdraws USDC from the Morpho vault back to your wallet. Withdrawals depend on the vault having free liquidity.'}
        {needsApproval && approval ? ` Step 1 approves exactly this amount (${isDeposit ? 'USDC' : 'vault shares'}) for Morpho's contract ${short(approval.spender)}; step 2 sends the transaction.` : ''}
      </p>

      <TxStatus state={tx.state} chainId={chainId} />
      <TxButton
        network={network}
        tone={isDeposit ? 'deposit' : 'withdraw'}
        label={isDeposit ? (needsApproval ? 'Approve and deposit' : 'Deposit to Morpho') : needsApproval ? 'Approve and withdraw' : 'Withdraw from Morpho'}
        blocked={blocked}
        onClick={submit}
        busy={tx.busy}
        busyLabel={tx.state.step ? `${tx.state.step}…` : 'Working…'}
      />
    </div>
  )
}
