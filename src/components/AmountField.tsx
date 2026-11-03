import { glass } from './ui'
import { fmtExact } from '@/vaultflow/format'
import { formatUnitsExact } from '@/onchain-money'

interface Props {
  value: string
  onChange: (value: string) => void
  /** Spendable balance (raw units) used for the Max shortcut. */
  balance?: bigint
  decimals: number
  balanceLabel: string
  disabled?: boolean
  hideMax?: boolean
  id: string
}

export function AmountField({ value, onChange, balance, decimals, balanceLabel, disabled, hideMax, id }: Props) {
  const handle = (raw: string) => {
    const cleaned = raw.replace(/,/g, '.').replace(/[^0-9.]/g, '')
    if (!/^\d*\.?\d*$/.test(cleaned)) return
    const [, frac] = cleaned.split('.')
    if (frac !== undefined && frac.length > decimals) return
    onChange(cleaned)
  }

  return (
    <div className="rounded-2xl p-4" style={glass.inner}>
      <label htmlFor={id} className="sr-only">
        Amount in USDC
      </label>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        disabled={disabled}
        value={value}
        onChange={(e) => handle(e.target.value)}
        placeholder="0.00"
        className="display w-full bg-transparent text-4xl font-bold tabular-nums outline-none placeholder:text-[color:var(--subtle)] disabled:opacity-50"
        style={{ color: 'var(--ink)' }}
      />
      <div className="mt-2 flex items-center justify-between">
        <span className="text-xs" style={{ color: 'var(--subtle)' }}>
          USDC
        </span>
        {hideMax ? null : (
          <button
            type="button"
            disabled={balance === undefined || disabled}
            onClick={() => balance !== undefined && onChange(formatUnitsExact(balance, decimals))}
            className="min-h-6 text-xs font-semibold tabular-nums disabled:opacity-40"
            style={{ color: 'var(--accent-hover)' }}
          >
            {balance !== undefined ? `${balanceLabel}: ${fmtExact(balance, decimals)} · Max` : `${balanceLabel} unavailable`}
          </button>
        )}
      </div>
    </div>
  )
}
