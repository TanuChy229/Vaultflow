import type { Locks, Tab } from '@/components/ActionBar'
import type { View } from '@/components/navItems'
import type { HistoryView } from '@/hooks/useEngine'
import type { VaultData } from '@/hooks/useVaultData'
import type { Activity } from '@/history/types'
import type { VaultNetwork } from '@/vaultflow/network'

/** Everything a page needs. Pages never read the network or wallet on their own beyond this. */
export interface PageProps {
  network: VaultNetwork
  data: VaultData
  walletHistory: HistoryView<Activity>
  vaultHistory: HistoryView<Activity>
  /** Wallet connected and on the selected network. */
  connected: boolean
  walletConnected: boolean
  locks: Locks
  prefill: { to: string; amount: string }
  /** Open a section, optionally jumping to one part of it (for example crosschain + gateway). */
  navigate: (view: View, target?: string) => void
  /** The part of the current section a shortcut asked for. */
  target?: string
  openSheet: (tab: Tab) => void
}
