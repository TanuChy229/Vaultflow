import { ActionBar } from '@/components/ActionBar'
import { BalanceHero, type TreasuryExtra } from '@/components/BalanceHero'
import { FooterBanner } from '@/components/FooterBanner'
import { NetworkNotice } from '@/components/NetworkNotice'
import { RecentActivity } from '@/components/RecentActivity'
import { CircleShortcuts } from '@/components/CircleShortcuts'
import { morphoSupported, useMorphoChoice, useMorphoPosition, useMorphoVaults } from '@/morpho/hooks'
import type { PageProps } from './types'

export function OverviewPage({ network, data, walletHistory, vaultHistory, connected, walletConnected, navigate, openSheet }: PageProps) {
  // The treasury total includes your selected Morpho vault position. It is withheld until that read finishes, never shown partial.
  const vaults = useMorphoVaults(network)
  const { choice } = useMorphoChoice(network)
  const selected = vaults.data?.find((v) => v.address === choice)
  const position = useMorphoPosition(network, selected)
  const supported = morphoSupported(network)
  const extra: TreasuryExtra | undefined =
    supported && choice
      ? {
          label: selected?.name ?? 'Loading vault…',
          value: position.assets,
          pending: vaults.isPending || (Boolean(data.address) && position.assets === undefined && !position.error),
          error: position.error ?? (vaults.isError ? 'Could not load the vault list' : undefined),
        }
      : undefined

  return (
    <>
      <NetworkNotice network={network} data={data} />
      <BalanceHero network={network} data={data} extra={extra} />

      <section aria-labelledby="actions-title" className="pt-1">
        <h2 id="actions-title" className="mb-1 px-1 text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--subtle)' }}>
          Quick actions
        </h2>
        <ActionBar onOpen={(a) => (a === 'bridge' ? navigate('crosschain', 'cctp') : openSheet(a))} connected={walletConnected} />
      </section>

      <RecentActivity wallet={walletHistory} vault={vaultHistory} network={network} connected={connected} onViewAll={() => navigate('transactions')} />
      <CircleShortcuts onGo={navigate} />
      <FooterBanner />
    </>
  )
}
