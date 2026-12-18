import { ArrowLeftRight, Coins, FileCode2, Fuel, Landmark, Layers, Terminal, WalletCards, type LucideIcon } from 'lucide-react'
import type { VaultNetwork } from '@/vaultflow/network'
import { glass } from '../ui'

type Tone = 'live' | 'setup' | 'info' | 'access'

interface Product {
  id: string
  name: string
  icon: LucideIcon
  blurb: string
  status: (network: VaultNetwork) => { label: string; tone: Tone }
  /** Which VaultFlow screen opens it. */
  go: 'send' | 'crosschain' | 'circle'
}

export const PRODUCTS: Product[] = [
  { id: 'usdc', name: 'USDC', icon: Coins, blurb: 'Balances, transfers and payments on Arc', status: () => ({ label: 'Live', tone: 'live' }), go: 'send' },
  { id: 'cctp', name: 'CCTP V2', icon: ArrowLeftRight, blurb: 'Move USDC between chains', status: () => ({ label: 'Live', tone: 'live' }), go: 'crosschain' },
  { id: 'gateway', name: 'Gateway', icon: Layers, blurb: 'One USDC balance across chains', status: () => ({ label: 'Live', tone: 'live' }), go: 'crosschain' },
  { id: 'wallets', name: 'Circle Wallets', icon: WalletCards, blurb: 'Managed wallets through Circle APIs', status: () => ({ label: 'Setup required', tone: 'setup' }), go: 'circle' },
  { id: 'paymaster', name: 'Paymaster', icon: Fuel, blurb: 'Pay gas in USDC', status: (n) => (n.chainId ? { label: 'Built into Arc', tone: 'info' } : { label: 'Info', tone: 'info' }), go: 'circle' },
  { id: 'contracts', name: 'Contracts', icon: FileCode2, blurb: 'Your deployed contracts', status: (n) => (n.vaultStatus === 'verified' ? { label: 'Verified', tone: 'live' } : { label: 'Info', tone: 'info' }), go: 'circle' },
  { id: 'console', name: 'Console', icon: Terminal, blurb: 'Developer docs and keys', status: () => ({ label: 'Resources', tone: 'info' }), go: 'circle' },
  { id: 'cpn', name: 'Payments Network', icon: Landmark, blurb: 'Institutional payment rails', status: () => ({ label: 'Access required', tone: 'access' }), go: 'circle' },
]

const TONE: Record<Tone, string> = { live: 'var(--success)', setup: 'var(--warn)', info: 'var(--muted)', access: 'var(--warn)' }

/** Compact map of the Circle products the app uses, each with an honest status. */
export function EcosystemOverview({ network, onOpen }: { network: VaultNetwork; onOpen: (view: Product['go']) => void }) {
  return (
    <section aria-labelledby="eco-title">
      <h2 id="eco-title" className="mb-2 px-1 text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--subtle)' }}>
        Circle ecosystem
      </h2>
      <ul className="grid grid-cols-2 gap-2">
        {PRODUCTS.map((p) => {
          const s = p.status(network)
          return (
            <li key={p.id}>
              <button type="button" onClick={() => onOpen(p.go)} className="flex min-h-[88px] w-full flex-col items-start gap-1 rounded-2xl p-3 text-left transition-all hover:-translate-y-0.5 active:scale-[0.98]" style={glass.card}>
                <span className="flex w-full items-center justify-between">
                  <span className="flex size-8 items-center justify-center rounded-xl" style={{ background: 'var(--accent-soft)', color: 'var(--accent-hover)' }}>
                    <p.icon className="size-4" strokeWidth={1.8} aria-hidden />
                  </span>
                  <span className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: TONE[s.tone] }}>
                    <span className="size-1.5 rounded-full" style={{ background: TONE[s.tone] }} aria-hidden /> {s.label}
                  </span>
                </span>
                <span className="text-sm font-semibold">{p.name}</span>
                <span className="text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>{p.blurb}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
