import { ExternalLink, KeyRound, Monitor, Moon, Network, Palette, RefreshCw, Sun, type LucideIcon } from 'lucide-react'
import { useTheme, type ThemeMode } from '@/hooks/useTheme'
import type { VaultData } from '@/hooks/useVaultData'
import type { VaultNetwork } from '@/vaultflow/network'
import { ContractCard } from './ContractCard'
import { NetworkSwitch } from './NetworkSwitch'
import { glass, shadows } from './ui'

function Card({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl p-4" style={{ ...glass.card, boxShadow: shadows.card }}>
      <h2 className="display mb-3 flex items-center gap-2 px-1 text-base font-bold">
        <span style={{ color: 'var(--accent-hover)' }}>{icon}</span> {title}
      </h2>
      {children}
    </section>
  )
}

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: LucideIcon }[] = [
  { id: 'system', label: 'System', icon: Monitor },
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
]

function ThemeRow() {
  const { mode, setMode } = useTheme()
  return (
    <div className="grid grid-cols-3 gap-1 rounded-2xl p-1" style={glass.pill} role="radiogroup" aria-label="Theme">
      {THEME_OPTIONS.map(({ id, label, icon: Icon }) => {
        const selected = mode === id
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setMode(id)}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors active:scale-[0.98]"
            style={selected ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : { color: 'var(--muted)' }}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        )
      })}
    </div>
  )
}

export function SettingsPanel({ network, data }: { network: VaultNetwork; data: VaultData }) {
  return (
    <div className="space-y-3">
      <Card title="Network" icon={<Network className="size-4" aria-hidden />}>
        <NetworkSwitch />
        <p className="mt-3 px-1 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
          Showing {network.name} (chain {network.chainId}). Mainnet moves real USDC. Testnet uses test funds only. Your wallet must be on the same network before any transaction can be sent.
        </p>
      </Card>

      <Card title="Appearance" icon={<Palette className="size-4" aria-hidden />}>
        <ThemeRow />
        <p className="mt-3 px-1 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
          System follows your device. You can also switch with the sun/moon button at the top.
        </p>
      </Card>

      <ContractCard network={network} data={data} />

      <Card title="Data" icon={<RefreshCw className="size-4" aria-hidden />}>
        <button
          type="button"
          onClick={() => void data.refresh()}
          disabled={data.fetching}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold transition-all hover:bg-[var(--surface-3)] active:scale-[0.98] disabled:opacity-60"
          style={glass.pill}
        >
          <RefreshCw className={`size-4 ${data.fetching ? 'animate-spin' : ''}`} aria-hidden /> Refresh balances
        </button>
        <a
          href={network.explorerBase}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold transition-all hover:bg-[var(--surface-3)] active:scale-[0.98]"
          style={glass.pill}
        >
          Open {network.name} explorer <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </Card>

      <Card title="Safety" icon={<KeyRound className="size-4" aria-hidden />}>
        <ul className="space-y-2 px-1 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
          <li>VaultFlow never asks for, stores, or sends your private key or seed phrase. Your wallet signs every transaction.</li>
          <li>Every balance and transaction shown is read from the blockchain. Nothing is simulated.</li>
          <li>The vault has not been independently audited. Start with small amounts.</li>
        </ul>
      </Card>
    </div>
  )
}
