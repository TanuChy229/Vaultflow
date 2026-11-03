// Fork-only setup (usage: bun run scripts/morpho-fork-prep.ts <vault>; needs `forge build` first): Arc's USDC moves balances through a native-coin precompile that plain anvil lacks, so the fork's
// USDC token code is replaced by a standard 6-decimal ERC-20 and balances are seeded. Morpho's contracts are the real ones.
import { readFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, getAddress, http, parseUnits, type Abi, type Hex } from 'viem'
import { arc } from 'viem/chains'
const rpc = 'http://127.0.0.1:8546'
const chain = { ...arc, rpcUrls: { default: { http: [rpc] } } }
const wallet = getAddress('0x881A83963Fb1987759B338048FE221E2db896584')
const pub = createPublicClient({ chain, transport: http(rpc) })
const wal = createWalletClient({ chain, account: wallet, transport: http(rpc) })
const art = JSON.parse(readFileSync('contracts/out/VaultFlow.Base.t.sol/MockERC20.json', 'utf8')) as { abi: Abi; bytecode: { object: Hex } }
const hash = await wal.deployContract({ abi: art.abi, bytecode: art.bytecode.object, args: ['USDC', 'USDC', 6] })
const rc = await pub.waitForTransactionReceipt({ hash })
const code = await pub.getCode({ address: rc.contractAddress! })
const USDC = '0x3600000000000000000000000000000000000000'
await pub.request({ method: 'anvil_setCode' as never, params: [USDC, code] as never })
const mint = (to: string, amt: bigint) => wal.writeContract({ address: USDC, abi: art.abi, functionName: 'mint', args: [to, amt] }).then((h) => pub.waitForTransactionReceipt({ hash: h }))
await mint(wallet, parseUnits('5', 6))
await mint('0x34CD04070dD72b14E241112F6d83812Df5Af7fCD', parseUnits('100000000', 6)) // Morpho Blue holds the lent funds
// The real vault adapters hold infinite USDC allowances to Morpho Blue in the real token's storage; recreate them for the mock.
const vaultAddr = getAddress(process.argv[2])
const vaultAbi = [
  { type: 'function', name: 'adaptersLength', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'adapters', stateMutability: 'view', inputs: [{ type: 'uint256' }], outputs: [{ type: 'address' }] },
] as const
const n = await pub.readContract({ address: vaultAddr, abi: vaultAbi, functionName: 'adaptersLength' })
for (let i = 0n; i < n; i++) {
  const adapter = await pub.readContract({ address: vaultAddr, abi: vaultAbi, functionName: 'adapters', args: [i] })
  await pub.request({ method: 'anvil_impersonateAccount' as never, params: [adapter] as never })
  await pub.request({ method: 'anvil_setBalance' as never, params: [adapter, '0xde0b6b3a7640000'] as never })
  const w = createWalletClient({ chain, account: adapter, transport: http(rpc) })
  const h = await w.writeContract({ address: USDC, abi: art.abi, functionName: 'approve', args: ['0x34CD04070dD72b14E241112F6d83812Df5Af7fCD', 2n ** 256n - 1n] })
  await pub.waitForTransactionReceipt({ hash: h })
  const h2 = await w.writeContract({ address: USDC, abi: art.abi, functionName: 'approve', args: [vaultAddr, 2n ** 256n - 1n] })
  await pub.waitForTransactionReceipt({ hash: h2 })
  console.log('adapter', adapter, 'approved Morpho Blue and the vault')
}
console.log('mock USDC installed at', USDC, 'user balance', await pub.readContract({ address: USDC, abi: art.abi, functionName: 'balanceOf', args: [wallet] }))
