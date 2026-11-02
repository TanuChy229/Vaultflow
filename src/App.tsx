import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ActionBar, actionLocks, type Tab } from '@/components/ActionBar'
import { ActivityList } from '@/components/ActivityList'
import { BalanceHero } from '@/components/BalanceHero'
import { BottomNav, type View } from '@/components/BottomNav'
import { Header } from '@/components/Header'
import { NetworkNotice } from '@/components/NetworkNotice'
import { NetworkStatus } from '@/components/NetworkStatus'
import { ProfileCard } from '@/components/ProfileCard'
import { ReceivePanel } from '@/components/ReceivePanel'
import { RecentActivity } from '@/components/RecentActivity'
import { SendPanel } from '@/components/SendPanel'
import { SettingsPanel } from '@/components/SettingsPanel'
import { VaultPanel } from '@/components/VaultPanel'
import { glass, shadows } from '@/components/ui'
import { useVaultHistory, useWalletHistory } from '@/hooks/useWalletHistory'
import { useVaultData } from '@/hooks/useVaultData'
import { useWalletGuard } from '@/hooks/useWalletGuard'
import { NetworkProvider, useVaultNetwork } from '@/vaultflow/network'

/** A payment link opens the Send tab with the recipient and amount prefilled (still validated). */
function readPrefill() {
  const params = new URLSearchParams(window.location.search)
  const to = params.get('to') ?? ''
  const amount = params.get('amount') ?? ''
  return { to: /^0x[0-9a-fA-F]{40}$/.test(to) ? to : '', amount: /^\d*\.?\d*$/.test(amount) ? amount : '' }
}

const TITLES: Record<Tab, string> = { send: 'Send USDC', receive: 'Receive USDC', deposit: 'Deposit to vault', withdraw: 'Withdraw from vault' }
const VIEW_TITLES: Record<Exclude<View, 'home'>, string> = { transactions: 'Transactions', profile: 'Profile', settings: 'Settings' }

function Dashboard() {
  const { network } = useVaultNetwork()
  const [prefill] = useState(readPrefill)
  const [view, setView] = useState<View>('home')
  const [tab, setTab] = useState<Tab>('send')
  const data = useVaultData(network)
  const walletHistory = useWalletHistory(network)
  const vaultHistory = useVaultHistory(network)
  const guard = useWalletGuard(network)
  const connected = guard.isConnected && !guard.wrongChain

  // A locked action can never stay selected: fall back to Send, which never depends on the vault.
  const locks = actionLocks(network, data, guard.isConnected)
  const activeTab: Tab = (tab === 'deposit' && locks.deposit) || (tab === 'withdraw' && locks.withdraw) ? 'send' : tab

  return (
    <div className="relative min-h-dvh overflow-x-hidden" style={{ background: 'var(--bg-gradient)' }}>
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
        <div style={{ position: 'absolute', top: '-6%', right: '-10%', width: 320, height: 320, borderRadius: '50%', background: 'radial-gradient(circle, rgba(34,211,238,0.16) 0%, transparent 70%)', filter: 'blur(50px)' }} />
        <div style={{ position: 'absolute', bottom: '10%', left: '-12%', width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, rgba(59,108,246,0.12) 0%, transparent 70%)', filter: 'blur(56px)' }} />
      </div>

      <div className="relative z-10 mx-auto max-w-md px-4 pb-44 pt-5">
        <Header />

        <AnimatePresence mode="wait">
          <motion.main key={view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="space-y-3">
            {view === 'home' && (
              <>
                <NetworkNotice network={network} data={data} />
                <BalanceHero network={network} data={data} />

                <section className="rounded-3xl p-4" style={{ ...glass.card, boxShadow: shadows.card }} aria-label="Actions">
                  <ActionBar value={activeTab} onChange={setTab} locks={locks} />
                  <h2 className="display mb-3 mt-5 px-1 text-lg font-bold">{TITLES[activeTab]}</h2>
                  <AnimatePresence mode="wait">
                    <motion.div key={`${network.chainId}-${activeTab}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                      {activeTab === 'send' && <SendPanel network={network} data={data} initialTo={prefill.to} initialAmount={prefill.amount} />}
                      {activeTab === 'receive' && <ReceivePanel network={network} />}
                      {activeTab === 'deposit' && <VaultPanel mode="deposit" network={network} data={data} />}
                      {activeTab === 'withdraw' && <VaultPanel mode="withdraw" network={network} data={data} />}
                    </motion.div>
                  </AnimatePresence>
                </section>

                <RecentActivity wallet={walletHistory} vault={vaultHistory} network={network} connected={connected} onViewAll={() => setView('transactions')} />
              </>
            )}

            {view !== 'home' && (
              <h1 className="display px-1 text-2xl font-bold" style={{ color: 'var(--navy-800)' }}>
                {VIEW_TITLES[view]}
              </h1>
            )}

            {view === 'transactions' && <ActivityList wallet={walletHistory} vault={vaultHistory} network={network} connected={connected} />}

            {view === 'profile' && (
              <>
                <ProfileCard network={network} />
                <NetworkStatus network={network} />
              </>
            )}

            {view === 'settings' && <SettingsPanel network={network} data={data} />}
          </motion.main>
        </AnimatePresence>

        <p className="mt-6 text-center text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>
          VaultFlow never asks for your private key or seed phrase. Every balance and transaction shown here is read from the blockchain.
        </p>
      </div>

      <BottomNav value={view} onChange={setView} />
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
