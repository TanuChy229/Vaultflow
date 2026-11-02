import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ActionBar, type Tab } from '@/components/ActionBar'
import { ActivityList } from '@/components/ActivityList'
import { BalanceHero } from '@/components/BalanceHero'
import { ContractCard } from '@/components/ContractCard'
import { Header } from '@/components/Header'
import { NetworkNotice } from '@/components/NetworkNotice'
import { NetworkStatus } from '@/components/NetworkStatus'
import { ReceivePanel } from '@/components/ReceivePanel'
import { SendPanel } from '@/components/SendPanel'
import { VaultPanel } from '@/components/VaultPanel'
import { glass } from '@/components/ui'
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

function Dashboard() {
  const { network } = useVaultNetwork()
  const [prefill] = useState(readPrefill)
  const [tab, setTab] = useState<Tab>('send')
  const data = useVaultData(network)
  const walletHistory = useWalletHistory(network)
  const vaultHistory = useVaultHistory(network)
  const guard = useWalletGuard(network)

  return (
    <div className="relative min-h-dvh overflow-hidden" style={{ background: 'var(--bg-gradient)' }}>
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
        <div style={{ position: 'absolute', top: '8%', left: '5%', width: 280, height: 280, borderRadius: '50%', background: 'radial-gradient(circle, rgba(133,177,237,0.22) 0%, transparent 70%)', filter: 'blur(60px)' }} />
        <div style={{ position: 'absolute', bottom: '8%', right: '8%', width: 260, height: 260, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,205,131,0.20) 0%, transparent 70%)', filter: 'blur(58px)' }} />
      </div>

      <div className="relative z-10 mx-auto max-w-md px-4 pb-24 pt-6">
        <Header />
        <NetworkStatus network={network} />
        <NetworkNotice network={network} data={data} />

        <main className="space-y-3">
          <BalanceHero network={network} data={data} />

          <section className="rounded-3xl p-4" style={glass.card} aria-label="Actions">
            <div className="mb-4">
              <ActionBar value={tab} onChange={setTab} network={network} />
            </div>

            <AnimatePresence mode="wait">
              <motion.div key={`${network.chainId}-${tab}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                {tab === 'send' && <SendPanel network={network} data={data} initialTo={prefill.to} initialAmount={prefill.amount} />}
                {tab === 'receive' && <ReceivePanel network={network} />}
                {tab === 'deposit' && <VaultPanel mode="deposit" network={network} data={data} />}
                {tab === 'withdraw' && <VaultPanel mode="withdraw" network={network} data={data} />}
              </motion.div>
            </AnimatePresence>
          </section>

          <ActivityList wallet={walletHistory} vault={vaultHistory} network={network} connected={guard.isConnected && !guard.wrongChain} />
          <ContractCard network={network} data={data} />
        </main>

        <p className="mt-6 text-center text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>
          VaultFlow never asks for your private key or seed phrase. Every balance and transaction shown here is read from the blockchain.
        </p>
      </div>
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
