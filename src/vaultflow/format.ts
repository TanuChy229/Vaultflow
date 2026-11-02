import { Amount } from '@/onchain-money'

export const shortAddress = (addr: string) => `${addr.slice(0, 6)}…${addr.slice(-4)}`

/** Formats a raw token amount with thousands separators and 2–6 fraction digits. */
export function fmtToken(raw: bigint | undefined, decimals: number, digits = 2): string {
  if (raw === undefined) return '—'
  const fixed = Amount.fromRaw(raw, decimals).toFixed(digits)
  const [whole, frac] = fixed.split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return frac ? `${grouped}.${frac}` : grouped
}

/**
 * Exact balance text: every significant digit, trailing zeros trimmed to at least 2 decimals.
 * A small balance such as 0.075408 is never rounded to 0.08, and only a real zero reads "0.00".
 */
export function fmtExact(raw: bigint, decimals: number, maxDigits = decimals): string {
  const fixed = Amount.fromRaw(raw, decimals).toFixed(Math.min(maxDigits, decimals))
  const [whole, frac = ''] = fixed.split('.')
  const trimmed = frac.replace(/0+$/, '').padEnd(2, '0')
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${trimmed}`
}

export function fmtDateTime(unixSeconds: number | undefined): string {
  if (!unixSeconds) return ''
  return new Date(unixSeconds * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function timeAgo(unixSeconds: number | undefined): string {
  if (!unixSeconds) return ''
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - unixSeconds)
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}
