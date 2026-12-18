import { useEffect, useState, type ReactNode } from 'react'
import { ActivityList } from '@/components/ActivityList'
import { AnalyticsCard } from '@/components/AnalyticsCard'
import { ContractCard } from '@/components/ContractCard'
import { MorphoSection } from '@/components/MorphoSection'
import { NetworkNotice } from '@/components/NetworkNotice'
import { NetworkStatus } from '@/components/NetworkStatus'
import { ProfileCard } from '@/components/ProfileCard'
import { ReceivePanel } from '@/components/ReceivePanel'
import { SendSheet } from '@/components/SendSheet'
import { SettingsPanel } from '@/components/SettingsPanel'
import { VaultPanel } from '@/components/VaultPanel'
import { glass } from '@/components/ui'
import { CctpTransfer } from '@/circle/CctpTransfer'
import { ConsoleResources, ContractsInfo, CpnCard, PaymasterCard } from '@/circle/CircleInfo'
import { CircleShortcuts } from '@/components/CircleShortcuts'
import { UnifiedBalance } from '@/circle/UnifiedBalance'
import { WalletsPanel } from '@/circle/WalletsPanel'
import type { PageProps } from './types'

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-[28px] p-5" style={glass.card}>
      <h2 className="display text-lg font-bold">{title}</h2>
      {hint && (
        <p className="mb-3 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
          {hint}
        </p>
      )}
      {!hint && <div className="mb-3" />}
      {children}
    </section>
  )
}

/** USDC payment center: send, pay with a receipt, and receive. */
export function SendReceivePage({ network, data, prefill }: PageProps) {
  return (
    <>
      <NetworkNotice network={network} data={data} />
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <Card title="Payment center" hint="Send USDC from your wallet, or pay through the VaultFlowPay contract to leave an onchain receipt with an invoice ID and memo.">
          <SendSheet network={network} data={data} initialTo={prefill.to} initialAmount={prefill.amount} />
        </Card>
        <Card title="Receive USDC" hint="Share your address or a payment link. Incoming transfers show up in Transactions.">
          <ReceivePanel network={network} />
        </Card>
      </div>
    </>
  )
}

/** Your VaultFlow vault: deposit, withdraw, and the contract's live status. */
export function VaultPage({ network, data }: PageProps) {
  return (
    <>
      <NetworkNotice network={network} data={data} />
      <ContractCard network={network} data={data} />
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <Card title="Deposit" hint="Move USDC from your wallet into your VaultFlow vault.">
          <VaultPanel mode="deposit" network={network} data={data} />
        </Card>
        <Card title="Withdraw" hint="Take your own USDC back to your wallet. Always available, even if deposits are paused.">
          <VaultPanel mode="withdraw" network={network} data={data} />
        </Card>
      </div>
    </>
  )
}

/** Circle CCTP V2 transfers and the Gateway unified balance. */
export function CrossChainPage({ network, data, target }: PageProps) {
  const [tab, setTab] = useState<'cctp' | 'gateway'>(target === 'gateway' ? 'gateway' : 'cctp')
  return (
    <>
      <NetworkNotice network={network} data={data} />
      <div className="grid grid-cols-2 gap-1 rounded-2xl p-1" style={glass.pill} role="tablist" aria-label="Cross-chain tools">
        {(
          [
            ['cctp', 'Transfer (CCTP V2)'],
            ['gateway', 'Unified balance (Gateway)'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="min-h-11 rounded-xl px-2 text-xs font-semibold transition-colors sm:text-sm" style={tab === id ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : { color: 'var(--muted)' }}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'cctp' ? <CctpTransfer key={network.chainId} network={network} /> : <UnifiedBalance key={network.chainId} network={network} />}
    </>
  )
}

/** Everything Circle: product status, wallets, contracts, paymaster, payments network and developer resources. */
export function CirclePage({ network, navigate, target }: PageProps) {
  // A shortcut can ask for one panel; scroll to it once the page has mounted.
  useEffect(() => {
    if (!target) return
    const timer = window.setTimeout(() => document.getElementById(`circle-${target}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 260)
    return () => window.clearTimeout(timer)
  }, [target])

  return (
    <>
      <CircleShortcuts onGo={navigate} />
      <div id="circle-wallets" className="scroll-mt-4">
        <WalletsPanel network={network} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <PaymasterCard network={network} />
        <CpnCard />
      </div>
      <ContractsInfo network={network} />
      <ConsoleResources />
    </>
  )
}

export function MorphoPage({ network, data }: PageProps) {
  return (
    <>
      <NetworkNotice network={network} data={data} />
      <MorphoSection network={network} data={data} />
    </>
  )
}

export function TransactionsPage({ network, walletHistory, vaultHistory, connected }: PageProps) {
  return (
    <>
      <AnalyticsCard wallet={walletHistory} vault={vaultHistory} connected={connected} />
      <ActivityList wallet={walletHistory} vault={vaultHistory} network={network} connected={connected} />
    </>
  )
}

export function SettingsPage({ network, data }: PageProps) {
  return (
    <>
      <ProfileCard network={network} />
      <NetworkStatus network={network} />
      <SettingsPanel network={network} data={data} />
    </>
  )
}
