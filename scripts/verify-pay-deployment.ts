/**
 * Verifies a real VaultFlowPay deployment from the chain, read-only. It never sends a transaction.
 *
 *   bun run scripts/verify-pay-deployment.ts --tx <deployTxHash> [--chain 5042|5042002] [--usdc 0x...]
 *   bun run scripts/verify-pay-deployment.ts --address <0x...>   [--chain 5042|5042002] [--usdc 0x...]
 *
 * With --tx the contract address comes from the transaction receipt, never from typing.
 * Checks: RPC chain ID, receipt status, deployed code equals the compiled VaultFlowPay runtime
 * (USDC immutable masked; run `forge build` first), the immutable token equals the official Arc USDC,
 * and pay() rejects a zero-amount call exactly as the source says it should.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  getAddress,
  hexToBytes,
  http,
  isAddress,
  isHash,
  keccak256,
  parseAbi,
  toHex,
  type Address,
} from 'viem'
import { arc, arcTestnet } from 'viem/chains'
import { buildAddressExplorerUrl, buildTxExplorerUrl, getUsdc, requireChain } from '../src/onchain-facts'

const payAbi = parseAbi([
  'function usdc() view returns (address)',
  'function isPaid(address payer, address payee, bytes32 invoiceId) view returns (bool)',
  'function pay(address to, uint256 amount, bytes32 invoiceId, string memo)',
  'error InvalidAmount(uint256 amount, uint256 maximum)',
])

const args = process.argv.slice(2)
const flag = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const chainId = Number(flag('--chain') ?? 5042)
const chain = chainId === arcTestnet.id ? arcTestnet : arc
const facts = requireChain(chain.id)
const officialUsdc = getUsdc(chain.id)
if (!officialUsdc) throw new Error('USDC is not registered for this chain')
const expectedUsdc = getAddress(flag('--usdc') ?? officialUsdc.address)
const client = createPublicClient({ chain, transport: http(facts.rpcUrls[0]) })

const failures: string[] = []
const pass = (msg: string) => console.log(`  PASS  ${msg}`)
const fail = (msg: string) => {
  failures.push(msg)
  console.log(`  FAIL  ${msg}`)
}

console.log(`Network: ${facts.name} (chain ${chain.id}) via ${facts.rpcUrls[0]}`)
let address: Address | undefined
const txArg = flag('--tx')
const addrArg = flag('--address')

if (txArg) {
  if (!isHash(txArg)) throw new Error('--tx must be a 32-byte transaction hash')
  const receipt = await client.getTransactionReceipt({ hash: txArg }).catch(() => undefined)
  if (!receipt) fail('No receipt found for that hash on this network (not mined yet, or wrong network).')
  else if (receipt.status !== 'success') fail('The deployment transaction reverted.')
  else if (!receipt.contractAddress) fail('The transaction did not create a contract. Use the deployment transaction hash, or pass --address.')
  else {
    address = getAddress(receipt.contractAddress)
    pass(`Receipt: success in block ${receipt.blockNumber}, contract address ${address}`)
  }
} else if (addrArg) {
  if (!isAddress(addrArg)) throw new Error('--address is not a valid address')
  address = getAddress(addrArg)
} else {
  console.error('Provide --tx <deploymentTxHash> (preferred) or --address <0x...>')
  process.exit(1)
}

if (address) {
  if (address.toLowerCase() === expectedUsdc.toLowerCase()) fail('That is the USDC token address, not a VaultFlowPay contract.')

  const rpcChain = await client.getChainId()
  if (rpcChain === chain.id) pass(`RPC reports chain ${rpcChain}`)
  else fail(`RPC reports chain ${rpcChain}, expected ${chain.id}`)

  const code = await client.getCode({ address })
  if (!code || code === '0x') fail('No contract code at that address.')
  else {
    pass(`Contract code present (${(code.length - 2) / 2} bytes)`)
    const artifactPath = 'contracts/out/VaultFlowPay.sol/VaultFlowPay.json'
    if (!existsSync(artifactPath)) {
      fail(`Compiled artifact ${artifactPath} not found. Run forge build, then re-run this check.`)
    } else {
      const art = JSON.parse(readFileSync(artifactPath, 'utf8')) as {
        deployedBytecode: { object: string; immutableReferences: Record<string, { start: number; length: number }[]> }
      }
      const expected = hexToBytes(art.deployedBytecode.object as `0x${string}`)
      const actual = hexToBytes(code)
      if (expected.length !== actual.length) fail(`Code length ${actual.length} differs from compiled ${expected.length}.`)
      else {
        const ranges = Object.values(art.deployedBytecode.immutableReferences).flat()
        for (const { start, length } of ranges) {
          expected.fill(0, start, start + length)
          actual.fill(0, start, start + length)
        }
        // Drop the compiler metadata trailer (CBOR + 2-byte length): it differs when the same code is compiled
        // from a flattened file (Remix) instead of the project's imports, but executable code is identical.
        const stripMeta = (b: Uint8Array) => b.slice(0, b.length - 2 - (((b[b.length - 2] ?? 0) << 8) | (b[b.length - 1] ?? 0)))
        if (keccak256(toHex(stripMeta(expected))) === keccak256(toHex(stripMeta(actual)))) pass('Deployed code equals the compiled VaultFlowPay (USDC immutable and metadata hash ignored)')
        else fail('Deployed code does NOT match the compiled VaultFlowPay.')
      }
    }

    try {
      const token = await client.readContract({ address, abi: payAbi, functionName: 'usdc' })
      if (token.toLowerCase() === expectedUsdc.toLowerCase()) pass(`usdc() = ${token} (official Arc USDC)`)
      else fail(`usdc() = ${token}, expected ${expectedUsdc}`)
      await client.readContract({
        address,
        abi: payAbi,
        functionName: 'isPaid',
        args: [expectedUsdc, expectedUsdc, `0x${'11'.repeat(32)}`],
      })
      pass('isPaid() answers')
    } catch (e) {
      fail(`Read failed: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`)
    }

    try {
      await client.simulateContract({
        account: '0x000000000000000000000000000000000000dEaD',
        address,
        abi: payAbi,
        functionName: 'pay',
        args: ['0x000000000000000000000000000000000000bEEF', 0n, `0x${'00'.repeat(32)}`, ''],
      })
      fail('pay() with a zero amount did not revert.')
    } catch (e) {
      const reverted = e instanceof BaseError ? e.walk((x) => x instanceof ContractFunctionRevertedError) : undefined
      if (reverted instanceof ContractFunctionRevertedError && reverted.data?.errorName === 'InvalidAmount') pass('pay(0) reverts with InvalidAmount (eth_call only, nothing sent)')
      else fail(`pay(0) did not behave as expected: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`)
    }
  }
  console.log(`\nExplorer: ${buildAddressExplorerUrl(chain.id, address)}`)
  if (txArg && isHash(txArg)) console.log(`Deploy tx: ${buildTxExplorerUrl(chain.id, txArg)}`)
}

if (failures.length) {
  console.log(`\nNOT VERIFIED: ${failures.length} check(s) failed.`)
  process.exit(1)
}
console.log('\nVERIFIED: this contract is a genuine VaultFlowPay deployment on this network.')

if (args.includes('--write-env') && address) {
  const key = `VITE_VAULTFLOWPAY_ADDRESS_${chain.id}`
  const current = existsSync('.env') ? readFileSync('.env', 'utf8') : ''
  if (new RegExp(`^${key}=.+`, 'm').test(current)) {
    console.log(`.env already sets ${key}. Edit it by hand if you want to replace it.`)
  } else {
    appendFileSync('.env', `${current && !current.endsWith('\n') ? '\n' : ''}${key}=${address}\n`)
    console.log(`Appended to .env:\n${key}=${address}\nRestart the dev server so Vite reloads .env.`)
  }
}
