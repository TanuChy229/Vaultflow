import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { actionLocks, type Tab } from '@/components/ActionBar'
import { ActionSheet } from '@/components/ActionSheet'
import { BottomNav } from '@/components/BottomNav'
import { Header } from '@/components/Header'
import { ReceivePanel } from '@/components/ReceivePanel'
import { SendSheet } from '@/components/SendSheet'
import { SwapPanel } from '@/circle/SwapPanel'
import { SideNav } from '@/components/SideNav'
import { VaultPanel } from '@/components/VaultPanel'
import { VIEW_TITLES, type View } from '@/components/navItems'
import { useVaultHistory, useWalletHistory } from '@/hooks/useWalletHistory'
import { useVaultData } from '@/hooks/useVaultData'
import { useWalletGuard } from '@/hooks/useWalletGuard'
import { CirclePage, CrossChainPage, MorphoPage, SendReceivePage, SettingsPage, TransactionsPage, VaultPage } from '@/pages/pages'
import { OverviewPage } from '@/pages/OverviewPage'
import type { PageProps } from '@/pages/types'
import { NetworkProvider, useVaultNetwork } from '@/vaultflow/network'

/** A payment link opens the Send tab with the recipient and amount prefilled (still validated). */
function readPrefill() {
  const params = new URLSearchParams(window.location.search)
  const to = params.get('to') ?? ''
  const amount = params.get('amount') ?? ''
  return { to: /^0x[0-9a-fA-F]{40}$/.test(to) ? to : '', amount: /^\d*\.?\d*$/.test(amount) ? amount : '' }
}

function Dashboard() {
  const { network } = useVaultNetwork()
  const [prefill] = useState(readPrefill)
  const [nav, setNav] = useState<{ view: View; target?: string }>({ view: 'overview' })
  const view = nav.view
  const go = (next: View, target?: string) => setNav({ view: next, target })
  const [sheet, setSheet] = useState<Tab | null>(() => (prefill.to ? 'send' : null))
  const data = useVaultData(network)
  const walletHistory = useWalletHistory(network)
  const vaultHistory = useVaultHistory(network)
  const guard = useWalletGuard(network)
  const connected = guard.isConnected && !guard.wrongChain

  // A locked action can never be open: Deposit and Withdraw close themselves if the vault stops being usable.
  const locks = actionLocks(network, data, guard.isConnected)
  const openSheet: Tab | null = (sheet === 'deposit' && locks.deposit) || (sheet === 'withdraw' && locks.withdraw) ? null : sheet

  const page: PageProps = { network, data, walletHistory, vaultHistory, connected, walletConnected: guard.isConnected, locks, prefill, navigate: go, target: nav.target, openSheet: setSheet }

  return (
    <div className="relative min-h-dvh overflow-x-hidden" style={{ background: 'var(--bg-gradient)' }}>
      <SideNav value={view} onChange={(v) => go(v)} />

      <div className="relative z-10 mx-auto max-w-md px-4 pb-44 pt-5 lg:max-w-4xl lg:pb-16 lg:pl-64 lg:pr-6">
        <Header />

        <AnimatePresence mode="wait">
          <motion.main key={`${view}:${nav.target ?? ''}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="space-y-3">
            {view !== 'overview' && (
              <h1 className="display px-1 text-2xl font-bold text-[color:var(--ink)]">{VIEW_TITLES[view]}</h1>
            )}
            {view === 'overview' && <OverviewPage {...page} />}
            {view === 'sendreceive' && <SendReceivePage {...page} />}
            {view === 'vault' && <VaultPage {...page} />}
            {view === 'crosschain' && <CrossChainPage {...page} />}
            {view === 'circle' && <CirclePage {...page} />}
            {view === 'morpho' && <MorphoPage {...page} />}
            {view === 'transactions' && <TransactionsPage {...page} />}
            {view === 'settings' && <SettingsPage {...page} />}
          </motion.main>
        </AnimatePresence>

        <p className="mt-6 text-center text-[11px] text-pretty" style={{ color: 'var(--muted)' }}>
          VaultFlow never asks for your private key or seed phrase. Every balance and transaction shown here is read from the blockchain.
        </p>
      </div>

      <ActionSheet tab={openSheet} onClose={() => setSheet(null)}>
        {openSheet === 'send' && <SendSheet network={network} data={data} initialTo={prefill.to} initialAmount={prefill.amount} />}
        {openSheet === 'receive' && <ReceivePanel network={network} />}
        {openSheet === 'swap' && <SwapPanel network={network} />}
        {openSheet === 'deposit' && <VaultPanel mode="deposit" network={network} data={data} />}
        {openSheet === 'withdraw' && <VaultPanel mode="withdraw" network={network} data={data} />}
      </ActionSheet>

      <BottomNav view={view} target={nav.target} onGo={go} />
    </div>
  )
}

export default function App() {
  return (
    <NetworkProvider>
      <Dashboard />
    </NetworkProvider>
  )
}
