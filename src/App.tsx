import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ActionBar, actionLocks, type Tab } from '@/components/ActionBar'
import { ActionSheet } from '@/components/ActionSheet'
import { ActivityList } from '@/components/ActivityList'
import { BalanceHero } from '@/components/BalanceHero'
import { BottomNav, type View } from '@/components/BottomNav'
import { FooterBanner } from '@/components/FooterBanner'
import { Header } from '@/components/Header'
import { NetworkNotice } from '@/components/NetworkNotice'
import { NetworkStatus } from '@/components/NetworkStatus'
import { ProfileCard } from '@/components/ProfileCard'
import { ReceivePanel } from '@/components/ReceivePanel'
import { RecentActivity } from '@/components/RecentActivity'
import { SendPanel } from '@/components/SendPanel'
import { SettingsPanel } from '@/components/SettingsPanel'
import { VaultPanel } from '@/components/VaultPanel'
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

const VIEW_TITLES: Record<Exclude<View, 'home'>, string> = { transactions: 'Transactions', profile: 'Profile', settings: 'Settings' }

function Dashboard() {
  const { network } = useVaultNetwork()
  const [prefill] = useState(readPrefill)
  const [view, setView] = useState<View>('home')
  const [sheet, setSheet] = useState<Tab | null>(() => (prefill.to ? 'send' : null))
  const data = useVaultData(network)
  const walletHistory = useWalletHistory(network)
  const vaultHistory = useVaultHistory(network)
  const guard = useWalletGuard(network)
  const connected = guard.isConnected && !guard.wrongChain

  // A locked action can never be open: Deposit and Withdraw close themselves if the vault stops being usable.
  const locks = actionLocks(network, data, guard.isConnected)
  const openSheet: Tab | null = (sheet === 'deposit' && locks.deposit) || (sheet === 'withdraw' && locks.withdraw) ? null : sheet

  return (
    <div className="relative min-h-dvh overflow-x-hidden" style={{ background: 'var(--bg-gradient)' }}>
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
        <div style={{ position: 'absolute', top: '-8%', right: '-14%', width: 340, height: 340, borderRadius: '50%', background: 'radial-gradient(circle, rgba(47,123,255,0.30) 0%, transparent 70%)', filter: 'blur(48px)' }} />
        <div style={{ position: 'absolute', top: '38%', left: '-18%', width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, rgba(168,85,247,0.22) 0%, transparent 70%)', filter: 'blur(56px)' }} />
        <div style={{ position: 'absolute', bottom: '-6%', right: '-10%', width: 320, height: 320, borderRadius: '50%', background: 'radial-gradient(circle, rgba(16,185,129,0.16) 0%, transparent 70%)', filter: 'blur(56px)' }} />
        <div style={{ position: 'absolute', bottom: '22%', left: '30%', width: 220, height: 220, borderRadius: '50%', background: 'radial-gradient(circle, rgba(244,81,30,0.10) 0%, transparent 70%)', filter: 'blur(60px)' }} />
      </div>

      <div className="relative z-10 mx-auto max-w-md px-4 pb-44 pt-5">
        <Header />

        <AnimatePresence mode="wait">
          <motion.main key={view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="space-y-3">
            {view === 'home' && (
              <>
                <NetworkNotice network={network} data={data} />
                <BalanceHero network={network} data={data} />

                <section aria-labelledby="actions-title" className="pt-1">
                  <h2 id="actions-title" className="display mb-2.5 px-1 text-sm font-semibold uppercase tracking-[0.14em] text-white/70">
                    Quick actions
                  </h2>
                  <ActionBar onOpen={setSheet} locks={locks} connected={guard.isConnected} />
                </section>

                <RecentActivity wallet={walletHistory} vault={vaultHistory} network={network} connected={connected} onViewAll={() => setView('transactions')} />
                <FooterBanner />
              </>
            )}

            {view !== 'home' && (
              <h1 className="display px-1 text-2xl font-bold text-white">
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

        <p className="mt-6 text-center text-[11px] text-pretty" style={{ color: 'rgba(255,255,255,0.55)' }}>
          VaultFlow never asks for your private key or seed phrase. Every balance and transaction shown here is read from the blockchain.
        </p>
      </div>

      <ActionSheet tab={openSheet} onClose={() => setSheet(null)}>
        {openSheet === 'send' && <SendPanel network={network} data={data} initialTo={prefill.to} initialAmount={prefill.amount} />}
        {openSheet === 'receive' && <ReceivePanel network={network} />}
        {openSheet === 'deposit' && <VaultPanel mode="deposit" network={network} data={data} />}
        {openSheet === 'withdraw' && <VaultPanel mode="withdraw" network={network} data={data} />}
      </ActionSheet>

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
