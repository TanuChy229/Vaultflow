import { CheckCircle2, ExternalLink, ShieldAlert } from 'lucide-react'
import type { VaultData } from '@/hooks/useVaultData'
import { buildAddressExplorerUrl } from '@/onchain-facts'
import { fmtToken, shortAddress } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { DeploymentChecklist } from './DeploymentChecklist'
import { glass } from './ui'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-xs">
      <dt style={{ color: 'var(--muted)' }}>{label}</dt>
      <dd className="text-right font-semibold tabular-nums">{children}</dd>
    </div>
  )
}

export function ContractCard({ network, data }: { network: VaultNetwork; data: VaultData }) {
  const d = network.usdcDecimals
  const explorer = (addr: string) => (
    <a href={buildAddressExplorerUrl(network.chainId, addr)} target="_blank" rel="noopener noreferrer" className="mono inline-flex items-center gap-1" style={{ color: 'var(--accent-hover)' }}>
      {shortAddress(addr)} <ExternalLink className="size-3" />
    </a>
  )
  const solvent = data.totalAssets !== undefined && data.totalDeposits !== undefined ? data.totalAssets >= data.totalDeposits : undefined

  return (
    <section className="rounded-3xl p-4" style={glass.card} aria-labelledby="contract-title">
      <h2 id="contract-title" className="display mb-1 px-1 text-base font-bold">
        VaultFlow contract
      </h2>
      {!network.vault ? (
        <DeploymentChecklist network={network} />
      ) : (
        <dl className="px-1">
          <Row label="Address">{explorer(network.vault)}</Row>
          <Row label="Onchain check">
            <span className="inline-flex items-center gap-1" style={{ color: 'var(--success)' }}>
              <CheckCircle2 className="size-3.5" /> Bytecode and token verified
            </span>
          </Row>
          <Row label="Owner">{data.owner ? explorer(data.owner) : '—'}</Row>
          <Row label="Total deposited">{fmtToken(data.totalDeposits, d)} USDC</Row>
          <Row label="Vault limit">{fmtToken(data.totalCap, d, 0)} USDC</Row>
          <Row label="Per-account limit">{fmtToken(data.userCap, d, 0)} USDC</Row>
          <Row label="Status">{data.paused === undefined ? '—' : data.paused ? 'Deposits paused' : 'Active'}</Row>
          <Row label="Backing">
            {solvent === undefined ? (
              '—'
            ) : solvent ? (
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--success)' }}>
                <CheckCircle2 className="size-3.5" /> Fully backed
              </span>
            ) : (
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--danger)' }}>
                <ShieldAlert className="size-3.5" /> Shortfall
              </span>
            )}
          </Row>
        </dl>
      )}
      <p className="mt-2 px-1 text-[11px] text-pretty" style={{ color: 'var(--subtle)' }}>
        Read live from the contract. The owner can pause deposits and change limits, but cannot move or freeze your withdrawals.
      </p>
    </section>
  )
}
