/**
 * Small local API for Circle developer-controlled wallets. It exists so the Circle API key and entity secret never
 * reach the browser: they are read from the server environment only, and no response ever contains them.
 *
 *   bun run server        # listens on 127.0.0.1:3001; Vite proxies /api/* to it
 *
 * Endpoints (all JSON):
 *   GET  /circle/status    whether credentials are configured
 *   GET  /circle/wallets   wallets in your Circle account with their USDC balances
 *   POST /circle/wallets   create one EOA wallet on Arc or Arc Testnet (body: {"blockchain":"ARC"|"ARC-TESTNET"})
 *
 * It can list and create wallets only. It cannot move funds.
 */
import { initiateDeveloperControlledWalletsClient } from '@circle-fin/developer-controlled-wallets'

const apiKey = process.env.CIRCLE_API_KEY
const entitySecret = process.env.CIRCLE_ENTITY_SECRET ?? process.env.ENTITY_SECRET
const configured = Boolean(apiKey && entitySecret)
const client = configured ? initiateDeveloperControlledWalletsClient({ apiKey: apiKey!, entitySecret: entitySecret! }) : undefined

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
const fail = (e: unknown, fallback: string) => {
  const message = e instanceof Error ? e.message : fallback
  // Never echo anything that could carry a credential.
  return json({ error: message.replace(/(TEST_API_KEY|LIVE_API_KEY):[\w:-]+/g, '[redacted]').slice(0, 300) || fallback }, 502)
}

const BLOCKCHAINS = new Set(['ARC', 'ARC-TESTNET'])

async function listWallets() {
  if (!client) return json({ error: 'Circle credentials are not configured on the server.' }, 503)
  const res = await client.listWallets({ pageSize: 50 })
  const wallets = res.data?.wallets ?? []
  const out = await Promise.all(
    wallets.map(async (w) => {
      let usdc: string | undefined
      try {
        const bal = await client.getWalletTokenBalance({ id: w.id })
        usdc = bal.data?.tokenBalances?.find((t) => t.token.symbol === 'USDC')?.amount ?? '0'
      } catch {
        usdc = undefined
      }
      return { id: w.id, address: w.address, blockchain: w.blockchain, state: w.state, accountType: w.accountType, walletSetId: w.walletSetId, createDate: w.createDate, usdc }
    }),
  )
  return json({ wallets: out })
}

async function createWallet(req: Request) {
  if (!client) return json({ error: 'Circle credentials are not configured on the server.' }, 503)
  if (!req.headers.get('content-type')?.includes('application/json')) return json({ error: 'Expected JSON.' }, 415)
  const body = (await req.json().catch(() => ({}))) as { blockchain?: string }
  if (!body.blockchain || !BLOCKCHAINS.has(body.blockchain)) return json({ error: 'blockchain must be ARC or ARC-TESTNET.' }, 400)
  const sets = await client.listWalletSets({ pageSize: 10 })
  let walletSetId = sets.data?.walletSets?.[0]?.id
  if (!walletSetId) {
    const created = await client.createWalletSet({ name: 'VaultFlow' })
    walletSetId = created.data?.walletSet?.id
  }
  if (!walletSetId) return json({ error: 'Could not create a wallet set.' }, 502)
  const res = await client.createWallets({ blockchains: [body.blockchain as 'ARC' | 'ARC-TESTNET'], count: 1, walletSetId, accountType: 'EOA' })
  const w = res.data?.wallets?.[0]
  return json({ wallet: w ? { id: w.id, address: w.address, blockchain: w.blockchain, state: w.state } : null }, 201)
}

Bun.serve({
  hostname: '127.0.0.1',
  port: Number(process.env.SERVER_PORT ?? 3001),
  async fetch(req) {
    const { pathname } = new URL(req.url)
    try {
      if (req.method === 'GET' && pathname === '/circle/status') return json({ configured, apiKey: Boolean(apiKey), entitySecret: Boolean(entitySecret) })
      if (req.method === 'GET' && pathname === '/circle/wallets') return await listWallets()
      if (req.method === 'POST' && pathname === '/circle/wallets') return await createWallet(req)
      return json({ error: 'Not found' }, 404)
    } catch (e) {
      return fail(e, 'Circle request failed')
    }
  },
})

console.log(`Circle wallets API on http://127.0.0.1:${process.env.SERVER_PORT ?? 3001} (credentials ${configured ? 'configured' : 'NOT configured'})`)
