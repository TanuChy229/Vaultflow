import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, ExternalLink, KeyRound, Loader2, Plus, RefreshCw, ShieldCheck, Wallet } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAccount } from 'wagmi'
import { glass } from '@/components/ui'
import { buildAddressExplorerUrl, getChain } from '@/onchain-facts'
import { shortAddress } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { Avatar } from '@/components/Avatar'

interface Status {
  configured: boolean
  apiKey: boolean
  entitySecret: boolean
}
interface CircleWallet {
  id: string
  address: string
  blockchain: string
  state: string
  usdc?: string
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, init)
  const body = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`)
  return body
}

/** Reports whether the Circle Wallets service is reachable and configured. Used by the Overview cards too. */
export function useCircleStatus() {
  return useQuery({
    queryKey: ['circle-status'],
    retry: false,
    refetchInterval: 60_000,
    queryFn: () => api<Status>('/circle/status'),
  })
}

/**
 * Wallet management. Your connected browser wallet is the one that signs everything in VaultFlow. This panel adds
 * Circle developer-controlled wallets: Circle holds the keys, a small server (server/index.ts) holds the API credentials,
 * and the browser never sees them.
 */
export function WalletsPanel({ network }: { network: VaultNetwork }) {
  const { address, connector, isConnected } = useAccount()
  const qc = useQueryClient()
  const status = useCircleStatus()
  const [copied, setCopied] = useState<string>()
  const configured = status.data?.configured === true

  const wallets = useQuery({
    queryKey: ['circle-wallets'],
    enabled: configured,
    retry: 1,
    queryFn: () => api<{ wallets: CircleWallet[] }>('/circle/wallets'),
  })
  const create = useMutation({
    mutationFn: () => api('/circle/wallets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ blockchain: network.isMainnet ? 'ARC' : 'ARC-TESTNET' }) }),
    onSuccess: () => {
      toast.success('Circle wallet created')
      void qc.invalidateQueries({ queryKey: ['circle-wallets'] })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not create the wallet'),
  })

  const copy = (value: string) => {
    void navigator.clipboard.writeText(value).then(() => {
      setCopied(value)
      setTimeout(() => setCopied(undefined), 1500)
    })
  }

  return (
    <div className="space-y-3">
      <section className="rounded-[28px] p-5" style={glass.card} aria-labelledby="wm-connected">
        <h2 id="wm-connected" className="display flex items-center gap-2 text-base font-bold">
          <Wallet className="size-4" style={{ color: 'var(--accent-hover)' }} aria-hidden /> Connected wallet
        </h2>
        {isConnected && address ? (
          <div className="mt-3 flex items-center gap-3">
            <Avatar address={address} size={44} />
            <div className="min-w-0 flex-1">
              <p className="mono truncate text-sm font-medium">{shortAddress(address)}</p>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                {connector?.name ?? 'Browser wallet'} · you sign every transaction, VaultFlow never holds your keys
              </p>
            </div>
            <button type="button" onClick={() => copy(address)} className="min-h-11 rounded-xl px-3 text-xs font-semibold transition-colors hover:bg-[var(--surface-3)]" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
              {copied === address ? 'Copied' : 'Copy'}
            </button>
          </div>
        ) : (
          <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>No wallet connected. Use Connect in the top bar.</p>
        )}
      </section>

      <section className="rounded-[28px] p-5" style={glass.card} aria-labelledby="wm-circle">
        <div className="flex items-start justify-between gap-2">
          <h2 id="wm-circle" className="display flex items-center gap-2 text-base font-bold">
            <ShieldCheck className="size-4" style={{ color: 'var(--accent-hover)' }} aria-hidden /> Circle Wallets
          </h2>
          {configured && (
            <button type="button" onClick={() => void wallets.refetch()} disabled={wallets.isFetching} aria-label="Refresh Circle wallets" className="flex size-11 items-center justify-center rounded-full transition-colors hover:bg-[var(--surface-3)]" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
              <RefreshCw className={`size-4 ${wallets.isFetching ? 'animate-spin' : ''}`} aria-hidden />
            </button>
          )}
        </div>

        {status.isPending ? (
          <p className="mt-3 flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}>
            <Loader2 className="size-4 animate-spin" aria-hidden /> Checking the Circle Wallets service…
          </p>
        ) : status.isError ? (
          <div className="mt-3 rounded-2xl p-3 text-xs text-pretty" style={glass.inner}>
            <p className="font-semibold" style={{ color: 'var(--warn)' }}>Service not running</p>
            <p className="mt-1" style={{ color: 'var(--muted)' }}>
              Circle Wallets needs the small VaultFlow server so your Circle API credentials stay off the browser. Start it with <code className="mono">bun run server</code>. A static deployment (for example on Vercel) has no server, so this panel stays unavailable there.
            </p>
          </div>
        ) : !configured ? (
          <div className="mt-3 rounded-2xl p-3 text-xs text-pretty" style={glass.inner}>
            <p className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--warn)' }}>
              <KeyRound className="size-3.5" aria-hidden /> Credentials needed
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4" style={{ color: 'var(--muted)' }}>
              <li>Circle API key: {status.data.apiKey ? 'found' : 'missing'} (<code className="mono">CIRCLE_API_KEY</code>)</li>
              <li>Entity secret: {status.data.entitySecret ? 'found' : 'missing'} (<code className="mono">CIRCLE_ENTITY_SECRET</code>)</li>
            </ul>
            <p className="mt-2" style={{ color: 'var(--muted)' }}>Add them to the server environment (never to a <code className="mono">VITE_</code> variable), then restart the server. Ask Arc Studio to set them up and it will create the key and register the entity secret with a backup step.</p>
          </div>
        ) : wallets.isPending ? (
          <p className="mt-3 flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}>
            <Loader2 className="size-4 animate-spin" aria-hidden /> Loading your Circle wallets…
          </p>
        ) : wallets.isError ? (
          <p className="mt-3 text-sm" style={{ color: 'var(--danger)' }} role="alert">
            Could not load wallets: {wallets.error.message}
          </p>
        ) : (
          <>
            {wallets.data.wallets.length === 0 ? (
              <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>No Circle wallets in this account yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {wallets.data.wallets.map((w) => {
                  const chainId = w.blockchain === 'ARC' ? 5042 : w.blockchain === 'ARC-TESTNET' ? 5042002 : undefined
                  const explorer = chainId && getChain(chainId) ? buildAddressExplorerUrl(chainId, w.address) : undefined
                  return (
                    <li key={w.id} className="flex items-center gap-3 rounded-2xl p-3" style={glass.inner}>
                      <div className="min-w-0 flex-1">
                        <p className="mono truncate text-sm font-medium">{shortAddress(w.address)}</p>
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>
                          {w.blockchain} · {w.state.toLowerCase()} · {w.usdc !== undefined ? `${w.usdc} USDC` : 'balance unavailable'}
                        </p>
                      </div>
                      <button type="button" onClick={() => copy(w.address)} aria-label="Copy wallet address" className="flex size-11 items-center justify-center rounded-xl transition-colors hover:bg-[var(--surface-3)]">
                        <Copy className="size-4" aria-hidden />
                      </button>
                      {explorer && (
                        <a href={explorer} target="_blank" rel="noopener noreferrer" aria-label="Open in explorer" className="flex size-11 items-center justify-center rounded-xl transition-colors hover:bg-[var(--surface-3)]">
                          <ExternalLink className="size-4" aria-hidden />
                        </a>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            <button type="button" onClick={() => create.mutate()} disabled={create.isPending} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>
              <Plus className="size-4" aria-hidden /> {create.isPending ? 'Creating…' : `Create a Circle wallet on ${network.name}`}
            </button>
            <p className="mt-2 text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>This service can list and create wallets only. It cannot send funds.</p>
          </>
        )}
      </section>
    </div>
  )
}
