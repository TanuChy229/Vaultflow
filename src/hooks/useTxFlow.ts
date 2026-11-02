import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAccount, usePublicClient } from 'wagmi'
import { toast } from 'sonner'
import type { Hash } from 'viem'
import { buildTxExplorerUrl, requireChain } from '@/onchain-facts'
import { parseOnchainError } from '@/vaultflow/errors'
import { addSessionTx, updateSessionTx } from './sessionTxs'

export type TxPhase = 'idle' | 'wallet' | 'confirming' | 'success' | 'error'

export interface TxState {
  phase: TxPhase
  /** Short label of the step in flight, e.g. "Approve USDC". */
  step?: string
  hash?: Hash
  error?: string
}

export interface TxStep {
  label: string
  /** Raw token amount moved by this step, for the history list. */
  amount?: bigint
  /** Prepares and submits the transaction; resolves with its hash. */
  send: () => Promise<Hash>
}

/**
 * Runs one or more sequential transactions and reports real states only:
 * wallet prompt, waiting for the receipt, confirmed, or failed.
 * Refuses to start unless the wallet is on the expected network, and refreshes
 * balances only after a transaction is confirmed.
 */
export function useTxFlow(chainId: number, onConfirmed?: () => void) {
  const [state, setState] = useState<TxState>({ phase: 'idle' })
  const { address, chainId: walletChainId } = useAccount()
  const client = usePublicClient({ chainId })
  const queryClient = useQueryClient()

  const run = useCallback(
    async (steps: TxStep[], successMessage: string): Promise<boolean> => {
      if (!address || walletChainId !== chainId) {
        const message = `Switch your wallet to ${requireChain(chainId).name} before sending.`
        setState({ phase: 'error', error: message })
        toast.error(message)
        return false
      }
      if (!client) {
        setState({ phase: 'error', error: 'Network client unavailable. Refresh and try again.' })
        return false
      }
      try {
        let lastHash: Hash | undefined
        for (const step of steps) {
          setState({ phase: 'wallet', step: step.label, hash: lastHash })
          const hash = await step.send()
          lastHash = hash
          addSessionTx({ hash, chainId, account: address, label: step.label, amount: step.amount, status: 'pending', submittedAt: Date.now() })
          setState({ phase: 'confirming', step: step.label, hash })
          const receipt = await client.waitForTransactionReceipt({ hash })
          if (receipt.status !== 'success') {
            updateSessionTx(hash, 'failed')
            const message = `${step.label} failed onchain. No funds moved; only the network fee was spent.`
            setState({ phase: 'error', step: step.label, hash, error: message })
            toast.error(message, {
              action: { label: 'View', onClick: () => window.open(buildTxExplorerUrl(chainId, hash), '_blank', 'noopener,noreferrer') },
            })
            return false
          }
          updateSessionTx(hash, 'confirmed')
        }
        setState({ phase: 'success', hash: lastHash })
        toast.success(successMessage)
        // Balances refresh only now, after confirmation.
        await queryClient.invalidateQueries()
        onConfirmed?.()
        return true
      } catch (error) {
        const parsed = parseOnchainError(error)
        if (parsed.cancelled) {
          setState({ phase: 'idle' })
          toast(parsed.message)
        } else {
          setState((prev) => ({ phase: 'error', step: prev.step, hash: prev.hash, error: parsed.message }))
          toast.error(parsed.message)
        }
        return false
      }
    },
    [address, chainId, client, onConfirmed, queryClient, walletChainId],
  )

  const reset = useCallback(() => setState({ phase: 'idle' }), [])
  const busy = state.phase === 'wallet' || state.phase === 'confirming'
  return { state, run, reset, busy }
}
