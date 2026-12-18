import { useQuery } from '@tanstack/react-query'
import { BookOpen, CheckCircle2, ExternalLink, Fuel, Globe2, Lock, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { usePublicClient } from 'wagmi'
import type { Address, PublicClient } from 'viem'
import { glass } from '@/components/ui'
import { buildAddressExplorerUrl } from '@/onchain-facts'
import { fmtExact, shortAddress } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { getKit } from './kit'

function Card({ id, title, icon, children }: { id: string; title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 rounded-[28px] p-5" style={glass.card} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="display mb-3 flex items-center gap-2 text-base font-bold">
        <span style={{ color: 'var(--accent-hover)' }}>{icon}</span> {title}
      </h2>
      {children}
    </section>
  )
}

const Chip = ({ tone, children }: { tone: 'ok' | 'info' | 'warn'; children: ReactNode }) => {
  const color = tone === 'ok' ? 'var(--success)' : tone === 'warn' ? 'var(--warn)' : 'var(--accent-hover)'
  return (
    <span className="inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ color, background: `color-mix(in srgb, ${color} 13%, transparent)` }}>
      {children}
    </span>
  )
}

/** Circle's own contracts for this network, from the Circle SDK registry, each checked live for deployed code. */
export function ContractsInfo({ network }: { network: VaultNetwork }) {
  const client = usePublicClient({ chainId: network.chainId }) as PublicClient | undefined
  const chain = getKit()
    .getSupportedChains()
    .find((c) => c.type === 'evm' && c.chainId === network.chainId)
  const v2 = chain?.type === 'evm' ? chain.cctp?.contracts?.v2 : undefined
  const gw = chain?.type === 'evm' ? chain.gateway?.contracts?.v1 : undefined
  const rows: { label: string; note: string; address?: string }[] =
    chain?.type === 'evm'
      ? [
          { label: 'USDC', note: 'Circle stablecoin', address: chain.usdcAddress ?? undefined },
          { label: 'EURC', note: 'Circle euro stablecoin', address: chain.eurcAddress ?? undefined },
          { label: 'CCTP V2 TokenMessenger', note: 'Burns USDC for cross-chain transfers', address: v2 && 'tokenMessenger' in v2 ? v2.tokenMessenger : undefined },
          { label: 'CCTP V2 MessageTransmitter', note: 'Receives attested messages and mints', address: v2 && 'messageTransmitter' in v2 ? v2.messageTransmitter : undefined },
          { label: 'Gateway Wallet', note: 'Holds deposits behind the unified balance', address: gw?.wallet },
          { label: 'Gateway Minter', note: 'Mints USDC when you spend', address: gw?.minter },
        ]
      : []

  const live = useQuery({
    queryKey: ['circle-contracts', network.chainId],
    enabled: Boolean(client && rows.length),
    staleTime: 60_000,
    retry: 1,
    queryFn: async () => {
      const out: Record<string, boolean> = {}
      await Promise.all(
        rows.filter((r) => r.address).map(async (r) => {
          const code = await client!.getCode({ address: r.address as Address })
          out[r.address as string] = Boolean(code && code !== '0x')
        }),
      )
      return out
    },
  })

  return (
    <Card id="circle-contracts" title="Circle contracts" icon={<Globe2 className="size-4" aria-hidden />}>
      <p className="mb-3 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
        The Circle infrastructure VaultFlow uses on {network.name}. Addresses come from Circle's App Kit registry and are checked onchain right now. Your own deployed contracts are under Vault.
      </p>
      {rows.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--muted)' }}>Circle's registry has no entry for this network.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const deployed = r.address ? live.data?.[r.address] : undefined
            return (
              <li key={r.label} className="flex items-center gap-3 rounded-2xl p-3" style={glass.inner}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{r.label}</p>
                  <p className="text-[11px]" style={{ color: 'var(--muted)' }}>{r.note}</p>
                  {r.address ? (
                    <a href={buildAddressExplorerUrl(network.chainId, r.address)} target="_blank" rel="noopener noreferrer" className="mono inline-flex items-center gap-1 text-xs" style={{ color: 'var(--accent-hover)' }}>
                      {shortAddress(r.address)} <ExternalLink className="size-3" aria-hidden />
                    </a>
                  ) : (
                    <p className="text-xs" style={{ color: 'var(--subtle)' }}>Not listed for this network</p>
                  )}
                </div>
                {r.address &&
                  (live.isPending ? (
                    <Chip tone="info">Checking</Chip>
                  ) : deployed ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--success)' }}><CheckCircle2 className="size-3.5" aria-hidden /> Deployed</span>
                  ) : live.isError ? (
                    <Chip tone="warn">Unverified</Chip>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--danger)' }}><XCircle className="size-3.5" aria-hidden /> No code</span>
                  ))}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

/** Circle Paymaster lets smart-account wallets pay gas in USDC. On Arc the gas token already is USDC. */
export function PaymasterCard({ network }: { network: VaultNetwork }) {
  const client = usePublicClient({ chainId: network.chainId }) as PublicClient | undefined
  const gas = useQuery({ queryKey: ['gas-price', network.chainId], enabled: Boolean(client), refetchInterval: 30_000, retry: 1, queryFn: () => client!.getGasPrice() })
  const TRANSFER_GAS = 65_000n // a reference gas limit for a plain USDC transfer, not a measurement of any specific transaction
  return (
    <Card id="circle-paymaster" title="Circle Paymaster" icon={<Fuel className="size-4" aria-hidden />}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-pretty">On {network.name}, you already pay gas in USDC.</p>
        <Chip tone="ok">Built in</Chip>
      </div>
      <p className="mt-2 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
        Circle Paymaster lets smart-contract wallets on other chains pay network fees in USDC instead of the chain's native coin. Arc's native gas token is USDC, so every wallet here, including the one you connected, already pays fees in USDC with no extra setup. Paymaster applies to smart-account (ERC-4337) wallets on supported chains.
      </p>
      <div className="mt-3 rounded-2xl p-3 text-xs tabular-nums" style={glass.inner} aria-live="polite">
        <p className="font-semibold">Live network fee</p>
        {gas.isPending ? (
          <p style={{ color: 'var(--muted)' }}>Reading the gas price…</p>
        ) : gas.data !== undefined ? (
          <p style={{ color: 'var(--ink-2)' }}>
            Gas price {fmtExact(gas.data, 9, 3)} gwei. A reference {TRANSFER_GAS.toString()}-gas transfer costs about {fmtExact(gas.data * TRANSFER_GAS, 18, 6)} USDC.
          </p>
        ) : (
          <p style={{ color: 'var(--danger)' }}>Could not read the gas price.</p>
        )}
      </div>
      <a href="https://developers.circle.com/paymaster" target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-1 text-xs font-semibold" style={{ color: 'var(--accent-hover)' }}>
        Paymaster documentation <ExternalLink className="size-3" aria-hidden />
      </a>
    </Card>
  )
}

const RESOURCES: { label: string; note: string; href: string }[] = [
  { label: 'Circle Console', note: 'API keys, wallets, webhooks and developer settings', href: 'https://console.circle.com' },
  { label: 'Circle developer docs', note: 'Guides and API reference for every product', href: 'https://developers.circle.com' },
  { label: 'USDC contract addresses', note: 'Official USDC addresses on every supported chain', href: 'https://developers.circle.com/stablecoins/usdc-contract-addresses' },
  { label: 'CCTP (cross-chain USDC)', note: 'Burn and mint transfers between chains', href: 'https://developers.circle.com/cctp' },
  { label: 'Gateway (unified balance)', note: 'One USDC balance across chains', href: 'https://developers.circle.com/gateway' },
  { label: 'Circle Wallets', note: 'Developer-controlled, user-controlled and modular wallets', href: 'https://developers.circle.com/wallets' },
  { label: 'Arc documentation', note: 'Arc chain, tools and App Kit', href: 'https://docs.arc.io' },
]

export function ConsoleResources() {
  return (
    <Card id="circle-console" title="Circle Console and developer resources" icon={<BookOpen className="size-4" aria-hidden />}>
      <ul className="space-y-1.5">
        {RESOURCES.map((r) => (
          <li key={r.href}>
            <a href={r.href} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-between gap-3 rounded-2xl px-3 py-2 transition-colors hover:bg-[var(--surface-3)]" style={glass.inner}>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{r.label}</span>
                <span className="block text-[11px]" style={{ color: 'var(--muted)' }}>{r.note}</span>
              </span>
              <ExternalLink className="size-4 shrink-0" style={{ color: 'var(--accent-hover)' }} aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function CpnCard() {
  return (
    <Card id="circle-cpn" title="Circle Payments Network" icon={<Lock className="size-4" aria-hidden />}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-pretty">Global stablecoin payments and fiat payouts, settled in USDC.</p>
        <Chip tone="warn">Access by approval</Chip>
      </div>
      <p className="mt-2 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
        Circle Payments Network (CPN) connects financial institutions to move and settle money with USDC, with FX quoting and compliance built in. Access requires onboarding with Circle before you can use its APIs, so VaultFlow cannot send CPN payments for you. This section is information only.
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs" style={{ color: 'var(--muted)' }}>
        <li>Eligibility: organizations onboarded by Circle. See the documentation for current requirements.</li>
        <li>Integration: Circle API credentials and the compliance steps described in the docs.</li>
        <li>For ordinary USDC payments, use Send and Pay with receipt in this app.</li>
      </ul>
      <a href="https://developers.circle.com/cpn" target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-1 text-xs font-semibold" style={{ color: 'var(--accent-hover)' }}>
        CPN documentation <ExternalLink className="size-3" aria-hidden />
      </a>
    </Card>
  )
}
