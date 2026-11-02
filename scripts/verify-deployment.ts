/**
 * Verifies a real VaultFlow deployment from the chain, read-only. It never sends a transaction.
 *
 *   bun run scripts/verify-deployment.ts --tx <deployTxHash> [--chain 5042|5042002] [--write-env]
 *   bun run scripts/verify-deployment.ts --address <0x...>   [--chain 5042|5042002] [--write-env]
 *
 * With --tx the contract address and deploy block come from the transaction receipt, never from typing.
 * Checks: RPC chain ID, receipt status, deployed code equals the compiled VaultFlow runtime (USDC
 * immutable masked), constructor token equals the official Arc USDC, and every UI read answers.
 * --write-env appends the VITE_ keys to .env and records the deployment, only if every check passed.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createPublicClient, getAddress, http, isAddress, isHash, type Address, type Hash } from 'viem'
import { arc, arcTestnet } from 'viem/chains'
import { buildAddressExplorerUrl, buildTxExplorerUrl, getUsdc, requireChain } from '../src/onchain-facts'
import { vaultFlowAbi } from '../src/vaultflow/abi'
import { checkVault } from '../src/vaultflow/verify'

const args = process.argv.slice(2)
const flag = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const chainId = Number(flag('--chain') ?? 5042)
const chain = chainId === arcTestnet.id ? arcTestnet : arc
const facts = requireChain(chain.id)
const usdc = getUsdc(chain.id)
if (!usdc) throw new Error('USDC is not registered for this chain')
const client = createPublicClient({ chain, transport: http(facts.rpcUrls[0]) })

const failures: string[] = []
const pass = (msg: string) => console.log(`  PASS  ${msg}`)
const fail = (msg: string) => {
  failures.push(msg)
  console.log(`  FAIL  ${msg}`)
}

let address: Address | undefined
let deployBlock: bigint | undefined
let deployTx: Hash | undefined

console.log(`Network: ${facts.name} (chain ${chain.id}) via ${facts.rpcUrls[0]}`)
const txArg = flag('--tx')
const addrArg = flag('--address')

if (txArg) {
  if (!isHash(txArg)) throw new Error('--tx must be a 32-byte transaction hash')
  const receipt = await client.getTransactionReceipt({ hash: txArg }).catch(() => undefined)
  if (!receipt) {
    fail('No receipt found for that hash on this network (not mined yet, or wrong network).')
  } else if (receipt.status !== 'success') {
    fail('The deployment transaction reverted.')
  } else if (!receipt.contractAddress) {
    fail('The transaction did not create a contract. Use the hash of the deployment transaction itself. If the deployer was a smart-contract wallet or multisig, use --address instead.')
  } else {
    address = getAddress(receipt.contractAddress)
    deployBlock = receipt.blockNumber
    deployTx = txArg
    pass(`Receipt: success in block ${deployBlock}, contract address ${address}`)
  }
} else if (addrArg) {
  if (!isAddress(addrArg)) throw new Error('--address is not a valid address')
  address = getAddress(addrArg)
} else {
  console.error('Provide --tx <deploymentTxHash> (preferred) or --address <0x...>')
  process.exit(1)
}

if (address) {
  if (address.toLowerCase() === usdc.address.toLowerCase()) fail('That is the USDC token address, not a VaultFlow contract.')
  const check = await checkVault(client, address, chain.id, getAddress(usdc.address))
  if (check.ok) {
    pass('Chain ID matches, runtime bytecode equals the compiled VaultFlow, token is the official USDC, all UI reads answer, deposit(0) and withdraw(0) are rejected by the contract itself')
    const read = (functionName: 'owner' | 'paused' | 'totalCap' | 'userCap' | 'totalDeposits' | 'totalAssets') =>
      client.readContract({ address: address, abi: vaultFlowAbi, functionName })
    const [owner, paused, totalCap, userCap, totalDeposits, totalAssets] = await Promise.all([
      read('owner'), read('paused'), read('totalCap'), read('userCap'), read('totalDeposits'), read('totalAssets'),
    ])
    console.log(`        owner=${owner} paused=${paused} totalCap=${totalCap} userCap=${userCap} totalDeposits=${totalDeposits} totalAssets=${totalAssets}`)
  } else {
    fail(check.reason)
  }

  // Explorer source verification (best effort: the mainnet explorer API may block automated requests).
  try {
    const res = await fetch(`${facts.explorerBase}/api/v2/smart-contracts/${address}`, { headers: { accept: 'application/json' } })
    const body = (await res.json()) as { is_verified?: boolean; is_fully_verified?: boolean; name?: string }
    if (body.is_fully_verified || body.is_verified) pass(`Explorer source verification: verified as ${body.name ?? 'contract'}`)
    else console.log('  NOTE  Explorer does not show this source as verified yet. Run the forge verify-contract step in docs/mainnet-deployment.md.')
  } catch {
    console.log(`  NOTE  Could not query the explorer API automatically. Check ${buildAddressExplorerUrl(chain.id, address)} shows "Contract Source Code Verified".`)
  }
}

console.log('')
if (failures.length > 0 || !address) {
  console.log(`NOT VERIFIED (${failures.length} problem${failures.length === 1 ? '' : 's'}). The app will keep the vault switched off.`)
  process.exit(1)
}

console.log(`VERIFIED: ${address}`)
if (txArg) console.log(`Deployment tx: ${buildTxExplorerUrl(chain.id, txArg)}`)
console.log(`Explorer: ${buildAddressExplorerUrl(chain.id, address)}`)

if (args.includes('--write-env')) {
  if (deployBlock === undefined) {
    console.log('--write-env needs --tx so the deploy block comes from the receipt. Nothing written.')
    process.exit(1)
  }
  const lines = `VITE_VAULTFLOW_ADDRESS_${chain.id}=${address}\nVITE_VAULTFLOW_DEPLOY_BLOCK_${chain.id}=${deployBlock}\n`
  const current = existsSync('.env') ? readFileSync('.env', 'utf8') : ''
  if (current.includes(`VITE_VAULTFLOW_ADDRESS_${chain.id}=`)) {
    console.log(`.env already defines VITE_VAULTFLOW_ADDRESS_${chain.id}. Edit it by hand if you really mean to replace it.`)
  } else {
    appendFileSync('.env', `${current.endsWith('\n') || current === '' ? '' : '\n'}${lines}`)
    console.log('Appended to .env:\n' + lines + 'Restart the dev server so Vite reloads .env.')
  }
  const file = 'contracts/deployments.json'
  const record = JSON.parse(readFileSync(file, 'utf8')) as { deployments: Record<string, unknown> }
  record.deployments[chain.id === 5042 ? 'arc-mainnet' : 'arc-testnet'] = {
    chainId: chain.id, address, deployTxHash: deployTx, deployBlock: Number(deployBlock), explorer: buildAddressExplorerUrl(chain.id, address), bytecodeVerifiedByScript: true,
  }
  writeFileSync(file, JSON.stringify(record, null, 2) + '\n')
  console.log(`Recorded in ${file}. Set VITE_VAULTFLOW_MAINNET_ENABLED=true by hand only when you are ready to accept mainnet deposits.`)
} else {
  console.log('Add --write-env to save the address and deploy block into .env.')
}
