import { ExternalLink, Fuel, Info, KeyRound, Landmark, WalletCards } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAccount } from 'wagmi'
import { RESOURCES } from '@/circle/resources'
import { buildAddressExplorerUrl } from '@/onchain-facts'
import { shortAddress } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { CopyAddress } from '../CopyAddress'
import { glass } from '../ui'
import { CircleBadge } from './CircleBadge'

function Section({ title, badge, icon, children }: { title: string; badge: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[28px] p-5" style={glass.card}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="display flex items-center gap-2 text-lg font-bold">
          <span style={{ color: 'var(--accent-hover)' }}>{icon}</span> {title}
        </h2>
        <CircleBadge label={badge} />
      </div>
      <div className="mt-3 space-y-3 text-sm text-pretty" style={{ color: 'var(--ink-2)' }}>{children}</div>
    </section>
  )
}

const Note = ({ tone = 'info', children }: { tone?: 'info' | 'warn'; children: ReactNode }) => (
  <p className="flex items-start gap-2 rounded-xl p-3 text-xs" style={{ background: tone === 'warn' ? 'color-mix(in srgb, var(--warn) 12%, transparent)' : 'var(--accent-soft)' }} role="note">
    <Info className="mt-0.5 size-4 shrink-0" style={{ color: tone === 'warn' ? 'var(--warn)' : 'var(--accent-hover)' }} aria-hidden />
    <span>{children}</span>
  </p>
)

const Link = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--accent-hover)' }}>
    {children} <ExternalLink className="size-3" aria-hidden />
  </a>
)

/** Your connected wallet, plus the honest state of Circle Wallets. */
export function WalletManagement({ network }: { network: VaultNetwork }) {
  const { address, connector, chain } = useAccount()
  return (
    <Section title="Wallet management" badge="Circle Wallets" icon={<WalletCards className="size-5" aria-hidden />}>
      <div className="rounded-2xl p-3" style={glass.inner}>
        <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: 'var(--muted)' }}>Connected wallet</p>
        {address ? (
          <>
            <p className="mono mt-1 break-all text-sm">{address}</p>
            <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>{connector?.name ?? 'Browser wallet'} · {chain?.name ?? 'unknown network'}</p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs"><CopyAddress address={address} /><Link href={buildAddressExplorerUrl(network.chainId, address)}>View on explorer</Link></div>
          </>
        ) : (
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>No wallet connected. Use the Connect button at the top.</p>
        )}
      </div>
      <Note tone="warn">
        Circle Wallets (developer-controlled or user-controlled) are not set up in this app. They need a Circle API key and, for developer-controlled wallets, a registered entity secret kept on a server you control. Secrets never go in browser code, so this stays off until a backend and credentials exist.
      </Note>
      <p className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--muted)' }}><KeyRound className="size-3.5" aria-hidden /> Your browser wallet signs every transaction. VaultFlow never sees your keys.</p>
      <Link href="https://developers.circle.com/wallets">Choose a Circle wallet type</Link>
    </Section>
  )
}

export function PaymasterCard() {
  return (
    <Section title="Gas in USDC" badge="Paymaster" icon={<Fuel className="size-5" aria-hidden />}>
      <p>On Arc, USDC is the native gas token, so you already pay transaction fees in USDC. No paymaster is needed here.</p>
      <Note>Circle Paymaster lets smart accounts pay gas in USDC on chains where the native token is something else. It needs a smart-account wallet, not a regular browser wallet, so VaultFlow does not enable it.</Note>
      <Link href="https://developers.circle.com/paymaster">Paymaster documentation</Link>
    </Section>
  )
}

export function ContractsCard({ network }: { network: VaultNetwork }) {
  const rows = [
    { name: 'VaultFlow vault', address: network.configuredVault, status: network.vaultStatus },
    { name: 'VaultFlowPay payments', address: network.configuredPay, status: network.payStatus },
    { name: 'USDC token', address: network.usdc, status: 'verified' as const },
  ]
  return (
    <Section title="Contracts" badge="Circle Contracts" icon={<Info className="size-5" aria-hidden />}>
      <p>Contracts this app uses on {network.name}. Status comes from an onchain check of the code, not from a label.</p>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.name} className="rounded-2xl p-3" style={glass.inner}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">{r.name}</p>
              <span className="text-[11px] font-semibold" style={{ color: r.status === 'verified' ? 'var(--success)' : r.status === 'failed' ? 'var(--danger)' : 'var(--muted)' }}>
                {r.status === 'verified' ? 'Verified onchain' : r.status === 'failed' ? 'Failed check' : r.status === 'checking' ? 'Checking…' : 'Not deployed'}
              </span>
            </div>
            {r.address ? <Link href={buildAddressExplorerUrl(network.chainId, r.address)}><span className="mono text-xs">{shortAddress(r.address)}</span></Link> : <p className="text-xs" style={{ color: 'var(--muted)' }}>No address configured for this network.</p>}
          </li>
        ))}
      </ul>
      <Link href="https://developers.circle.com/contracts">Circle Contracts documentation</Link>
    </Section>
  )
}

export function CpnCard() {
  return (
    <Section title="Circle Payments Network" badge="CPN" icon={<Landmark className="size-5" aria-hidden />}>
      <p>CPN is Circle's stablecoin payments network for moving and settling money globally, used by financial institutions for payouts and cross-border settlement.</p>
      <Note tone="warn">Access is by onboarding with Circle and requires a Circle account with CPN enabled. It is not available to individual wallets, so this is an information page, not a working feature.</Note>
      <Link href="https://developers.circle.com/cpn">Explore CPN</Link>
    </Section>
  )
}

export function ResourcesCard() {
  return (
    <Section title="Developer resources" badge="Console" icon={<KeyRound className="size-5" aria-hidden />}>
      <ul className="divide-y" style={{ borderColor: 'var(--line)' }}>
        {RESOURCES.map((r) => (
          <li key={r.href} className="py-2.5" style={{ borderColor: 'var(--line)' }}>
            <Link href={r.href}>{r.label}</Link>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>{r.description}</p>
          </li>
        ))}
      </ul>
    </Section>
  )
}
