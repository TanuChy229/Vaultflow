import { AlertTriangle, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { useWalletGuard } from '@/hooks/useWalletGuard'
import type { VaultData } from '@/hooks/useVaultData'
import { getChain } from '@/onchain-facts'
import type { VaultNetwork } from '@/vaultflow/network'

function Notice({ tone, children, action }: { tone: 'warn' | 'info'; children: ReactNode; action?: ReactNode }) {
  const warn = tone === 'warn'
  return (
    <div
      role={warn ? 'alert' : 'note'}
      className="flex items-start gap-3 rounded-2xl p-3 text-xs text-pretty"
      style={{
        background: warn ? 'color-mix(in srgb, var(--danger) 10%, transparent)' : 'var(--accent-soft)',
        border: `1px solid ${warn ? 'color-mix(in srgb, var(--danger) 30%, transparent)' : 'var(--line)'}`,
        color: 'var(--ink)',
      }}
    >
      {warn ? <AlertTriangle className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--danger)' }} /> : <Info className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--accent-hover)' }} />}
      <div className="flex-1">{children}</div>
      {action}
    </div>
  )
}

export function NetworkNotice({ network, data }: { network: VaultNetwork; data: VaultData }) {
  const guard = useWalletGuard(network)
  const walletChainName = guard.walletChainId ? (getChain(guard.walletChainId)?.name ?? `chain ${guard.walletChainId}`) : undefined

  return (
    <div className="mb-3 space-y-2">
      {guard.wrongChain && (
        <Notice
          tone="warn"
          action={
            <button type="button" onClick={guard.switchToTarget} disabled={guard.isSwitching} className="min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>
              {guard.isSwitching ? 'Switching…' : 'Switch'}
            </button>
          }
        >
          <strong>Wrong network.</strong> Your wallet is on {walletChainName}. VaultFlow is showing {network.name}. Transactions are blocked until you switch.
        </Notice>
      )}
      {network.isMainnet && (
        <Notice tone="info">
          <strong>Arc Mainnet uses real USDC.</strong> Transfers are final and cannot be reversed. Check every address before you confirm.
        </Notice>
      )}
      {!network.isMainnet && (
        <Notice tone="info">Arc Testnet: test funds only. Nothing here has real value.</Notice>
      )}
      {network.vaultStatus === 'not-configured' && (
        <Notice tone="warn">
          <strong>Vault not live on {network.name}.</strong> {network.depositsOffReason} Deposit and Withdraw are off. Send and Receive work normally because they never use the vault.
        </Notice>
      )}
      {network.vaultStatus === 'checking' && <Notice tone="info">{network.depositsOffReason}</Notice>}
      {network.vaultStatus === 'failed' && (
        <Notice tone="warn">
          <strong>Vault not live on {network.name}.</strong> The configured contract did not pass verification: {network.depositsOffReason} Deposit and Withdraw stay off. Send and Receive are unaffected.
        </Notice>
      )}
      {network.vaultStatus === 'verified' && !network.depositsEnabled && (
        <Notice tone="warn">
          <strong>Deposits are off.</strong> {network.depositsOffReason} Withdrawals work.
        </Notice>
      )}
      {data.paused && (
        <Notice tone="warn">
          <strong>Vault paused.</strong> Deposits and vault sends are paused. Withdrawals remain available.
        </Notice>
      )}
    </div>
  )
}
