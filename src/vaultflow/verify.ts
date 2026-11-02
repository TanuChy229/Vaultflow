import { BaseError, ContractFunctionRevertedError, getAddress, keccak256, type Address, type Hex, type PublicClient } from 'viem'
import { EXPECTED_RUNTIME } from './expected-code'
import { vaultFlowAbi } from './abi'

/** Zeroes the immutable slots (the USDC address) so deployments with different constructor args compare equal. */
export function maskImmutables(code: Hex): Hex {
  let body = code.slice(2)
  for (const [start, length] of EXPECTED_RUNTIME.immutableRanges) {
    body = body.slice(0, start * 2) + '00'.repeat(length) + body.slice((start + length) * 2)
  }
  return `0x${body}`
}

/** Any address works as the caller of a read-only simulation; it holds no funds and signs nothing. */
const PROBE_CALLER: Address = '0x000000000000000000000000000000000000dEaD'

/**
 * Calls deposit(0) / withdraw(0) as a read-only simulation (eth_call, nothing is sent). A genuine VaultFlow
 * must reject a zero amount with its own custom error, which proves the function exists and its guards run.
 * Returns false if it behaves differently; rethrows network errors so they are retried, not mistaken for a bad contract.
 */
async function rejectsZeroAmount(client: PublicClient, vault: Address, functionName: 'deposit' | 'withdraw', accepted: string[]): Promise<boolean> {
  try {
    await client.simulateContract({ account: PROBE_CALLER, address: vault, abi: vaultFlowAbi, functionName, args: [0n] })
    return false // a zero amount must never succeed
  } catch (error) {
    const reverted = error instanceof BaseError ? error.walk((e) => e instanceof ContractFunctionRevertedError) : undefined
    if (!(reverted instanceof ContractFunctionRevertedError)) throw error
    return accepted.includes(reverted.data?.errorName ?? '')
  }
}

export type VaultCheck =
  | { ok: true; owner: Address }
  | { ok: false; reason: string; transient?: boolean }

/**
 * Proves a configured address is a genuine VaultFlow for this network before the app treats it as live:
 * correct chain, deployed code equal to the compiled VaultFlow runtime, USDC set to the official token,
 * and every read the UI depends on answering.
 */
export async function checkVault(client: PublicClient, vault: Address, chainId: number, usdc: Address): Promise<VaultCheck> {
  try {
    const reported = await client.getChainId()
    if (reported !== chainId) return { ok: false, reason: `RPC reports chain ${reported}, expected ${chainId}.` }

    const code = await client.getCode({ address: vault })
    if (!code || code === '0x') return { ok: false, reason: 'No contract code exists at the configured address on this network.' }
    if ((code.length - 2) / 2 !== EXPECTED_RUNTIME.length || keccak256(maskImmutables(code)) !== EXPECTED_RUNTIME.codehash) {
      return { ok: false, reason: 'The code at this address is not the VaultFlow contract this app was built for.' }
    }

    const read = <F extends 'usdc' | 'owner' | 'paused' | 'totalCap' | 'userCap' | 'totalDeposits' | 'totalAssets'>(functionName: F) =>
      client.readContract({ address: vault, abi: vaultFlowAbi, functionName })
    const [token, owner] = await Promise.all([read('usdc'), read('owner')])
    await Promise.all([read('paused'), read('totalCap'), read('userCap'), read('totalDeposits'), read('totalAssets')])

    // deposit() checks the pause flag first, so a paused vault answers EnforcedPause instead; both prove the function works.
    if (!(await rejectsZeroAmount(client, vault, 'deposit', ['InvalidAmount', 'EnforcedPause']))) {
      return { ok: false, reason: 'deposit() did not behave like VaultFlow.deposit.' }
    }
    if (!(await rejectsZeroAmount(client, vault, 'withdraw', ['InvalidAmount']))) {
      return { ok: false, reason: 'withdraw() did not behave like VaultFlow.withdraw.' }
    }

    if (getAddress(token) !== getAddress(usdc)) return { ok: false, reason: 'The vault is configured for a different token than the official Arc USDC.' }
    return { ok: true, owner }
  } catch {
    return { ok: false, reason: 'Could not reach the network to verify the contract. Retrying.', transient: true }
  }
}
