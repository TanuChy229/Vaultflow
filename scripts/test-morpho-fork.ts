/**
 * Full deposit -> partial withdraw -> full redeem against a Morpho vault on a LOCAL anvil fork of Arc mainnet.
 * Nothing touches the real chain: anvil impersonates the wallet inside the fork, so no key is needed and no real funds move.
 *
 *   anvil --fork-url https://rpc.mainnet.arc.io --port 8546 --auto-impersonate --chain-id 5042 &
 *   forge build && bun run scripts/morpho-fork-prep.ts <vault>      # fork-only fixture, see that file
 *   bun run scripts/test-morpho-fork.ts <wallet> <vault> [amountUsdc=0.5] [rpc=http://127.0.0.1:8546]
 *
 * It uses the same SDK calls and exact-amount approvals as the app's Morpho panel.
 */
import { createPublicClient, createWalletClient, erc20Abi, formatUnits, getAddress, http, parseUnits, type Address } from 'viem'
import { arc } from 'viem/chains'
import { morphoVaultAbi } from '../src/morpho/api'
import { findApproval, withMorpho } from '../src/morpho/sdk'

const [walletArg, vaultArg, amountArg = '0.5', rpc = 'http://127.0.0.1:8546'] = process.argv.slice(2)
if (!walletArg || !vaultArg) throw new Error('Usage: test-morpho-fork.ts <wallet> <vault> [amountUsdc] [rpc]')
const wallet = getAddress(walletArg)
const vaultAddress = getAddress(vaultArg)
const usdc: Address = '0x3600000000000000000000000000000000000000'
const chain = { ...arc, rpcUrls: { default: { http: [rpc] } } }

const pub = createPublicClient({ chain, transport: http(rpc) })
const wal = createWalletClient({ chain, account: wallet, transport: http(rpc) })
const morpho = withMorpho(pub).morpho
const min = (a: bigint, b: bigint) => (a < b ? a : b)

let failed = 0
const check = (ok: boolean, msg: string) => {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) failed++
}
const usdcBal = () => pub.readContract({ address: usdc, abi: erc20Abi, functionName: 'balanceOf', args: [wallet] })
const shares = () => pub.readContract({ address: vaultAddress, abi: morphoVaultAbi, functionName: 'balanceOf', args: [wallet] })
const assetsOf = (s: bigint) => (s === 0n ? 0n : pub.readContract({ address: vaultAddress, abi: morphoVaultAbi, functionName: 'convertToAssets', args: [s] }))
const fmt = (n: bigint) => formatUnits(n, 6)

async function send(tx: { to: Address; data: `0x${string}`; value: bigint }) {
  await pub.call({ account: wallet, to: tx.to, data: tx.data, value: tx.value }) // same dry run as the app
  const hash = await wal.sendTransaction({ to: tx.to, data: tx.data, value: tx.value })
  const receipt = await pub.waitForTransactionReceipt({ hash })
  return receipt
}

const amount = parseUnits(amountArg, 6)
console.log(`Fork ${rpc} chain ${await pub.getChainId()} wallet ${wallet} vault ${vaultAddress}`)
console.log(`Start: wallet USDC ${fmt(await usdcBal())}, vault shares ${await shares()}`)
check((await pub.readContract({ address: vaultAddress, abi: morphoVaultAbi, functionName: 'asset' })) === usdc, 'Vault asset is the official Arc USDC')

// ---- Deposit ----
const v = morpho.vaultV2(vaultAddress, chain.id)
let data = await v.getData()
let dep = v.deposit({ amount, userAddress: wallet, vaultData: data })
const approval = findApproval(await dep.getRequirements())
check(Boolean(approval), `Deposit needs an approval; spender ${approval?.spender}`)
if (approval) {
  const r = await send({ to: usdc, data: (await import('viem')).encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [approval.spender, amount] }), value: 0n })
  check(r.status === 'success', 'Exact USDC approval confirmed')
  const allowance = await pub.readContract({ address: usdc, abi: erc20Abi, functionName: 'allowance', args: [wallet, approval.spender] })
  check(allowance === amount, `Allowance is exactly the deposit amount (${fmt(allowance)})`)
}
data = await v.getData()
dep = v.deposit({ amount, userAddress: wallet, vaultData: data })
check((await dep.getRequirements()).length === 0, 'No requirements left after the exact approval')
const before = await usdcBal()
const dr = await send(dep.buildTx())
check(dr.status === 'success', 'Deposit transaction confirmed')
const sh = await shares()
const as = await assetsOf(sh)
check(sh > 0n, `Received vault shares (${sh})`)
check(before - (await usdcBal()) >= amount, `Wallet USDC fell by at least the deposit (${fmt(before - (await usdcBal()))})`)
check(as >= amount - 2n, `Position is worth about the deposit (${fmt(as)} USDC)`)

// ---- Partial withdraw ----
const part = amount / 2n
data = await v.getData()
let wd = v.withdraw({ amount: part, userAddress: wallet, vaultData: data })
const shareApproval = findApproval(await wd.getRequirements())
if (shareApproval) {
  const needed = await pub.readContract({ address: vaultAddress, abi: morphoVaultAbi, functionName: 'previewWithdraw', args: [part] })
  const approveShares = min(await shares(), (needed * 101n) / 100n + 1n)
  const r = await send({ to: vaultAddress, data: (await import('viem')).encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [shareApproval.spender, approveShares] }), value: 0n })
  check(r.status === 'success', `Exact share approval confirmed (${approveShares} shares)`)
}
data = await v.getData()
wd = v.withdraw({ amount: part, userAddress: wallet, vaultData: data })
check((await wd.getRequirements()).length === 0, 'No requirements left before withdraw')
const b2 = await usdcBal()
const wr = await send(wd.buildTx())
check(wr.status === 'success', 'Partial withdraw confirmed')
check((await usdcBal()) - b2 >= part - 1n, `Wallet received the withdrawn USDC (+${fmt((await usdcBal()) - b2)})`)

// ---- Redeem everything ----
const all = await shares()
data = await v.getData()
let rd = v.redeem({ shares: all, userAddress: wallet })
const redeemApproval = findApproval(await rd.getRequirements())
if (redeemApproval) {
  const r = await send({ to: vaultAddress, data: (await import('viem')).encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [redeemApproval.spender, all] }), value: 0n })
  check(r.status === 'success', 'Exact share approval for full redeem confirmed')
}
rd = v.redeem({ shares: all, userAddress: wallet })
check((await rd.getRequirements()).length === 0, 'No requirements left before redeem')
const b3 = await usdcBal()
const rr = await send(rd.buildTx())
check(rr.status === 'success', 'Full redeem confirmed')
check((await shares()) === 0n, 'Vault shares are zero after redeem (no dust)')
console.log(`End: wallet USDC ${fmt(await usdcBal())} (gas on Arc is paid in USDC), redeem returned ${fmt((await usdcBal()) - b3)}`)

console.log(failed ? `\n${failed} check(s) FAILED` : '\nALL CHECKS PASSED on the fork')
process.exit(failed ? 1 : 0)
