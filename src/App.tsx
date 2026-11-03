import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ActionBar, actionLocks, type Tab } from '@/components/ActionBar'
import { ActionSheet } from '@/components/ActionSheet'
import { ActivityList } from '@/components/ActivityList'
import { BalanceHero } from '@/components/BalanceHero'
import { BottomNav, type View } from '@/components/BottomNav'
import { FooterBanner } from '@/components/FooterBanner'
import { Header } from '@/components/Header'
import { MorphoSection } from '@/components/MorphoSection'
import { NetworkNotice } from '@/components/NetworkNotice'
import { NetworkStatus } from '@/components/NetworkStatus'
import { ProfileCard } from '@/components/ProfileCard'
import { ReceivePanel } from '@/components/ReceivePanel'
import { RecentActivity } from '@/components/RecentActivity'
import { SendSheet } from '@/components/SendSheet'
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
      

      <div className="relative z-10 mx-auto max-w-md px-4 pb-44 pt-5">
        <Header />

        <AnimatePresence mode="wait">
          <motion.main key={view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="space-y-3">
            {view === 'home' && (
              <>
                <NetworkNotice network={network} data={data} />
                <BalanceHero network={network} data={data} />

                <section aria-labelledby="actions-title" className="pt-1">
                  <h2 id="actions-title" className="mb-1 px-1 text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--subtle)' }}>
                    Quick actions
                  </h2>
                  <ActionBar onOpen={setSheet} locks={locks} connected={guard.isConnected} />
                </section>

                <MorphoSection network={network} data={data} />

                <RecentActivity wallet={walletHistory} vault={vaultHistory} network={network} connected={connected} onViewAll={() => setView('transactions')} />
                <FooterBanner />
              </>
            )}

            {view !== 'home' && (
              <h1 className="display px-1 text-2xl font-bold text-[color:var(--ink)]">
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

        <p className="mt-6 text-center text-[11px] text-pretty" style={{ color: 'var(--muted)' }}>
          VaultFlow never asks for your private key or seed phrase. Every balance and transaction shown here is read from the blockchain.
        </p>
      </div>

      <ActionSheet tab={openSheet} onClose={() => setSheet(null)}>
        {openSheet === 'send' && <SendSheet network={network} data={data} initialTo={prefill.to} initialAmount={prefill.amount} />}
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
