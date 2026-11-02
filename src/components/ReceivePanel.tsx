import { useEffect, useState } from 'react'
import { Check, Copy, Link2 } from 'lucide-react'
import { toast } from 'sonner'
import { buildShareLink } from '@/lib/share'
import { shortAddress } from '@/vaultflow/format'
import type { VaultNetwork } from '@/vaultflow/network'
import { useWalletGuard } from '@/hooks/useWalletGuard'
import { AmountField } from './AmountField'
import { TxButton } from './TxButton'
import { glass } from './ui'

async function copy(text: string, ok: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(ok)
  } catch {
    toast.error('Copy failed. Select the text and copy it manually.')
  }
}

export function ReceivePanel({ network }: { network: VaultNetwork }) {
  const { address, wrongChain } = useWalletGuard(network)
  const [amount, setAmount] = useState('')
  const [copied, setCopied] = useState(false)
  const [base, setBase] = useState<string>()

  // Resolve the shareable base once; links must never come from window.location.
  useEffect(() => {
    let live = true
    void buildShareLink('/').then((url) => live && setBase(url))
    return () => {
      live = false
    }
  }, [])

  if (!address) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-pretty" style={{ color: 'var(--muted)' }}>
          Connect a wallet to see the address that receives USDC on {network.name}.
        </p>
        <TxButton network={network} label="" onClick={() => undefined} />
      </div>
    )
  }

  const requestLink = base ? `${base}${base.includes('?') ? '&' : '?'}to=${address}&amount=${encodeURIComponent(amount)}` : undefined

  return (
    <div className="space-y-3">
      <div className="rounded-2xl p-4" style={glass.inner}>
        <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          Your {network.name} address
        </p>
        <p className="mono mt-1 break-all text-sm" style={{ color: 'var(--ink)' }}>
          {address}
        </p>
        <button
          type="button"
          onClick={() => {
            void copy(address, 'Address copied')
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
          className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold"
          style={glass.pill}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Copied' : `Copy ${shortAddress(address)}`}
        </button>
      </div>

      {wrongChain && (
        <p className="text-xs text-pretty" style={{ color: 'var(--warn)' }}>
          Your wallet is on a different network. Only send {network.name} USDC to this address.
        </p>
      )}

      <div className="space-y-2">
        <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          Request a specific amount (optional)
        </p>
        <AmountField id="request-amount" value={amount} onChange={setAmount} decimals={network.usdcDecimals} balanceLabel="Amount" hideMax />
        <button
          type="button"
          disabled={!requestLink}
          onClick={() => requestLink && void copy(requestLink, 'Payment link copied')}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold disabled:opacity-40"
          style={glass.pill}
        >
          <Link2 className="size-4" /> Copy payment link
        </button>
      </div>

      <p className="text-xs text-pretty" style={{ color: 'var(--muted)' }}>
        Incoming USDC appears in Activity once it is confirmed onchain. Only send USDC on {network.name} to this address.
      </p>
    </div>
  )
}
