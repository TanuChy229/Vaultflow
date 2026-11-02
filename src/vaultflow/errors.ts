import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from 'viem'

export interface ParsedError {
  /** True when the user simply closed the wallet prompt. Not a failure. */
  cancelled: boolean
  message: string
}

const REVERT_COPY: Record<string, string> = {
  ZeroAddress: 'The address cannot be empty.',
  InvalidAmount: 'Enter an amount greater than zero.',
  InvalidRecipient: 'That recipient is not allowed.',
  TotalCapExceeded: 'The vault has reached its total deposit limit.',
  UserCapExceeded: 'This would exceed the per-account limit.',
  InsufficientBalance: 'Your vault balance is too low for this amount.',
  MemoTooLong: 'The note is too long (140 bytes max).',
  UnexpectedReceivedAmount: 'The token delivered a different amount than expected. Nothing was moved.',
  TokenBalanceDecreased: 'The token balance changed unexpectedly. Nothing was moved.',
  EnforcedPause: 'The vault is paused. Withdrawals still work.',
}

/** Turns any viem/wagmi error into short, actionable copy. Never surfaces raw RPC text. */
export function parseOnchainError(error: unknown): ParsedError {
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) {
      return { cancelled: true, message: 'Request cancelled in your wallet.' }
    }
    const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError)
    if (reverted instanceof ContractFunctionRevertedError) {
      const name = reverted.data?.errorName
      if (name && REVERT_COPY[name]) return { cancelled: false, message: REVERT_COPY[name] }
      if (reverted.reason) return { cancelled: false, message: `Transaction would fail: ${reverted.reason}` }
    }
  }
  const text = (error instanceof Error ? error.message : String(error)).toLowerCase()
  if (text.includes('user rejected') || text.includes('user denied')) {
    return { cancelled: true, message: 'Request cancelled in your wallet.' }
  }
  if (text.includes('insufficient funds') || text.includes('exceeds balance')) {
    return { cancelled: false, message: 'Not enough USDC to cover this amount plus network fees.' }
  }
  if (text.includes('reverted')) return { cancelled: false, message: 'The transaction was reverted onchain.' }
  if (text.includes('network') || text.includes('timeout') || text.includes('fetch')) {
    return { cancelled: false, message: 'Network issue. Check your connection and try again.' }
  }
  return { cancelled: false, message: 'Something went wrong. Please try again.' }
}
