/**
 * Read-only check of a wallet's USDC balance on Arc using the same calls and formatting as the app.
 * Usage: bun run scripts/check-balance.ts <address> [chainId]   (chainId defaults to 5042, Arc mainnet)
 * Sends no transactions and needs no keys.
 */
import { createPublicClient, erc20Abi, getAddress, http, isAddress } from 'viem'
import { arc, arcTestnet } from 'viem/chains'
import { getUsdc, requireChain } from '../src/onchain-facts'
import { fmtExact } from '../src/vaultflow/format'

const [addressArg, chainArg] = process.argv.slice(2)
if (!addressArg || !isAddress(addressArg)) {
  console.error('Usage: bun run scripts/check-balance.ts <address> [chainId]')
  process.exit(1)
}
const chainId = Number(chainArg ?? 5042)
const chain = chainId === arcTestnet.id ? arcTestnet : arc
const facts = requireChain(chain.id)
const usdc = getUsdc(chain.id)
if (!usdc) throw new Error('USDC is not registered for this chain')

const client = createPublicClient({ chain, transport: http(facts.rpcUrls[0]) })
const address = getAddress(addressArg)

const reportedChainId = await client.getChainId()
console.log(`RPC ${facts.rpcUrls[0]} reports chain ID ${reportedChainId} (expected ${chain.id})`)

const native = await client.getBalance({ address })
const erc20 = await client.readContract({ address: getAddress(usdc.address), abi: erc20Abi, functionName: 'balanceOf', args: [address] })
const decimals = await client.readContract({ address: getAddress(usdc.address), abi: erc20Abi, functionName: 'decimals' })

console.log(`Wallet:               ${address}`)
console.log(`eth_getBalance (raw): ${native}  ->  ${fmtExact(native, 18)} USDC (18 decimals, native gas view)`)
console.log(`balanceOf (raw):      ${erc20}  ->  ${fmtExact(erc20, usdc.decimals)} USDC (${decimals} decimals, ERC-20 view)`)
console.log(`Same funds in two views, not added together. Native truncated to 6 decimals: ${native / 10n ** 12n}`)
