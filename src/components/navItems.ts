import { ArrowLeftRight, Blocks, Globe, LayoutDashboard, Receipt, Settings, Sprout, Vault, type LucideIcon } from 'lucide-react'

export type View = 'overview' | 'sendreceive' | 'vault' | 'crosschain' | 'circle' | 'morpho' | 'transactions' | 'settings'

export interface NavItem {
  id: View
  label: string
  icon: LucideIcon
}

/** The eight sections, in order. The first four sit in the mobile bar; the rest live under More. */
export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'sendreceive', label: 'Send & Receive', icon: ArrowLeftRight },
  { id: 'vault', label: 'Vault', icon: Vault },
  { id: 'crosschain', label: 'Cross-chain', icon: Globe },
  { id: 'circle', label: 'Circle Ecosystem', icon: Blocks },
  { id: 'morpho', label: 'Morpho', icon: Sprout },
  { id: 'transactions', label: 'Transactions', icon: Receipt },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export const MOBILE_PRIMARY: readonly View[] = ['overview', 'vault', 'crosschain', 'morpho', 'settings']

export const VIEW_TITLES: Record<View, string> = Object.fromEntries(NAV_ITEMS.map((i) => [i.id, i.label])) as Record<View, string>
