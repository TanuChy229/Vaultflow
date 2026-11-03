import { BaseError, ContractFunctionRevertedError, getAddress, keccak256, type Address, type Hex, type PublicClient } from 'viem'
import { KNOWN_BUILDS, type KnownBuild } from './known-builds'
import { vaultFlowAbi } from './abi'
import { KNOWN_PAY_BUILDS } from './known-pay-builds'
import { vaultFlowPayAbi } from './payAbi'

/** Removes the compiler metadata trailer (CBOR + 2-byte length), which varies with the build environment. */
export function stripMetadata(code: Hex): string {
  const body = code.slice(2)
  const metaLen = parseInt(body.slice(-4), 16)
  return Number.isFinite(metaLen) && body.length > 4 + metaLen * 2 ? body.slice(0, body.length - 4 - metaLen * 2) : body
}

/** Returns the known build whose executable code equals `code` (immutable USDC slots ignored), if any. */
export function matchKnownBuild(code: Hex, builds: readonly KnownBuild[] = KNOWN_BUILDS): KnownBuild | undefined {
  const stripped = stripMetadata(code)
  return builds.find((build) => {
    if (stripped.length / 2 !== build.length) return false
    let masked = stripped
    for (const [start, length] of build.immutableRanges) {
      masked = masked.slice(0, start * 2) + '00'.repeat(length) + masked.slice((start + length) * 2)
    }
    return keccak256(`0x${masked}`) === build.codehash
  })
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
    if (!matchKnownBuild(code)) {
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

export type PayCheck = { ok: true } | { ok: false; reason: string; transient?: boolean }

/**
 * Proves a configured address is a genuine VaultFlowPay for this network before the app lets anyone pay through it:
 * correct chain, deployed code equal to a known compiled build, USDC set to the official token, and pay() rejecting
 * a zero amount with its own custom error (read-only simulation, nothing is sent).
 */
export async function checkPay(client: PublicClient, pay: Address, chainId: number, usdc: Address): Promise<PayCheck> {
  try {
    const reported = await client.getChainId()
    if (reported !== chainId) return { ok: false, reason: `RPC reports chain ${reported}, expected ${chainId}.` }

    const code = await client.getCode({ address: pay })
    if (!code || code === '0x') return { ok: false, reason: 'No contract code exists at the configured address on this network.' }
    if (!matchKnownBuild(code, KNOWN_PAY_BUILDS)) return { ok: false, reason: 'The code at this address is not the VaultFlowPay contract this app was built for.' }

    const token = await client.readContract({ address: pay, abi: vaultFlowPayAbi, functionName: 'usdc' })
    if (getAddress(token) !== getAddress(usdc)) return { ok: false, reason: 'The payment contract is configured for a different token than the official Arc USDC.' }

    try {
      await client.simulateContract({
        account: PROBE_CALLER,
        address: pay,
        abi: vaultFlowPayAbi,
        functionName: 'pay',
        args: ['0x0000000000000000000000000000000000000001', 0n, `0x${'00'.repeat(32)}`, ''],
      })
      return { ok: false, reason: 'pay() accepted a zero amount, which VaultFlowPay never does.' }
    } catch (error) {
      const reverted = error instanceof BaseError ? error.walk((e) => e instanceof ContractFunctionRevertedError) : undefined
      if (!(reverted instanceof ContractFunctionRevertedError)) throw error
      if (reverted.data?.errorName !== 'InvalidAmount') return { ok: false, reason: 'pay() did not behave like VaultFlowPay.pay.' }
    }
    return { ok: true }
  } catch {
    return { ok: false, reason: 'Could not reach the network to verify the contract. Retrying.', transient: true }
  }
}
