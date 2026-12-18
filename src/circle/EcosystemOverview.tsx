import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRightLeft, ChevronRight, CircleDollarSign, FileCode2, Fuel, Layers, Network, TerminalSquare, Wallet, type LucideIcon } from 'lucide-react'
import type { VaultNetwork } from '@/vaultflow/network'
import type { View } from '@/components/navItems'
import { getKit } from './kit'
import { useCircleStatus } from './WalletsPanel'

type Tone = 'ok' | 'info' | 'warn'
interface Product {
  id: string
  name: string
  blurb: string
  icon: LucideIcon
  view: View
  status: { label: string; tone: Tone }
}

const toneColor: Record<Tone, string> = { ok: 'var(--success)', info: 'var(--accent-hover)', warn: 'var(--warn)' }

/** Live status of every Circle product VaultFlow touches. Tap a card to open that part of the app. */
export function EcosystemOverview({ network, onOpen, compact = false }: { network: VaultNetwork; onOpen: (view: View) => void; compact?: boolean }) {
  const reduce = useReducedMotion()
  const wallets = useCircleStatus()
  const chain = getKit()
    .getSupportedChains()
    .find((c) => c.type === 'evm' && c.chainId === network.chainId)
  const cctp = chain?.type === 'evm' && Boolean(chain.cctp?.contracts?.v2)
  const gateway = chain?.type === 'evm' && Boolean(chain.gateway?.contracts?.v1)

  const walletsStatus: Product['status'] = wallets.isPending
    ? { label: 'Checking', tone: 'info' }
    : wallets.isError
      ? { label: 'Service offline', tone: 'warn' }
      : wallets.data.configured
        ? { label: 'Connected', tone: 'ok' }
        : { label: 'Credentials needed', tone: 'warn' }

  const products: Product[] = [
    { id: 'usdc', name: 'USDC', blurb: 'Balances, payments and treasury on Arc', icon: CircleDollarSign, view: 'sendreceive', status: { label: 'Live', tone: 'ok' } },
    { id: 'wallets', name: 'Circle Wallets', blurb: 'Developer-controlled wallet management', icon: Wallet, view: 'circle', status: walletsStatus },
    { id: 'cctp', name: 'CCTP V2', blurb: 'Cross-chain USDC transfers', icon: ArrowRightLeft, view: 'crosschain', status: cctp ? { label: 'Live', tone: 'ok' } : { label: 'Not on this network', tone: 'warn' } },
    { id: 'gateway', name: 'Gateway', blurb: 'One USDC balance across chains', icon: Layers, view: 'crosschain', status: gateway ? { label: 'Live', tone: 'ok' } : { label: 'Not on this network', tone: 'warn' } },
    { id: 'paymaster', name: 'Paymaster', blurb: 'Pay gas in USDC', icon: Fuel, view: 'circle', status: { label: 'Built into Arc', tone: 'ok' } },
    { id: 'contracts', name: 'Contracts', blurb: 'Circle contract infrastructure', icon: FileCode2, view: 'circle', status: { label: 'Verified onchain', tone: 'info' } },
    { id: 'console', name: 'Console', blurb: 'Developer resources and docs', icon: TerminalSquare, view: 'circle', status: { label: 'Resources', tone: 'info' } },
    { id: 'cpn', name: 'Payments Network', blurb: 'Institutional payments and payouts', icon: Network, view: 'circle', status: { label: 'Access by approval', tone: 'warn' } },
  ]

  return (
    <section aria-labelledby="ecosystem-title">
      <h2 id="ecosystem-title" className="mb-2 px-1 text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--subtle)' }}>
        Circle ecosystem
      </h2>
      <ul className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'}`}>
        {products.map((p, i) => {
          const Icon = p.icon
          return (
            <motion.li key={p.id} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, delay: reduce ? 0 : i * 0.03 }}>
              <button
                type="button"
                onClick={() => onOpen(p.view)}
                className="group flex min-h-[116px] w-full flex-col items-start gap-1.5 rounded-2xl p-3 text-left transition-[transform,background-color] duration-200 hover:bg-[var(--surface-3)] active:scale-[0.98]"
                style={{ background: 'var(--surface)', border: '1px solid var(--line)', boxShadow: 'var(--card-shadow)' }}
              >
                <span className="flex w-full items-center justify-between">
                  <span className="flex size-9 items-center justify-center rounded-xl" style={{ background: 'var(--accent-soft)', color: 'var(--accent-hover)' }}>
                    <Icon className="size-[18px]" strokeWidth={1.8} aria-hidden />
                  </span>
                  <ChevronRight className="size-4 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden />
                </span>
                <span className="text-sm font-semibold">{p.name}</span>
                <span className="text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>{p.blurb}</span>
                <span className="mt-auto inline-flex items-center gap-1 text-[10px] font-semibold" style={{ color: toneColor[p.status.tone] }}>
                  <span className="size-1.5 rounded-full" style={{ background: toneColor[p.status.tone] }} aria-hidden /> {p.status.label}
                </span>
              </button>
            </motion.li>
          )
        })}
      </ul>
    </section>
  )
}
