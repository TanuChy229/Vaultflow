import { useId } from 'react'

/** VaultFlow mark: a rounded navy vault tile with a cyan flow chevron. */
export function LogoMark({ size = 36 }: { size?: number }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" role="img" aria-label="VaultFlow logo">
      <defs>
        <linearGradient id={`${id}-bg`} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0f3460" />
          <stop offset="1" stopColor="#061429" />
        </linearGradient>
        <linearGradient id={`${id}-flow`} x1="10" y1="12" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#67e8f9" />
          <stop offset="1" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#${id}-bg)`} />
      <rect x="0.5" y="0.5" width="39" height="39" rx="11.5" stroke="var(--surface-3)" />
      <path d="M11 13l9 14 9-14" stroke={`url(#${id}-flow)`} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="20" cy="29.5" r="1.8" fill="#22d3ee" />
    </svg>
  )
}

export function Logo({ compact = false, subtitle }: { compact?: boolean; subtitle?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark size={compact ? 32 : 38} />
      <div className="leading-none">
        <span className="display text-[19px] font-bold tracking-tight" style={{ color: 'var(--ink)' }}>
          Vault<span style={{ color: 'var(--accent-hover)' }}>Flow</span>
        </span>
        {subtitle ? (
          <span className="mt-1 block">{subtitle}</span>
        ) : (
          !compact && (
            <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: 'var(--muted)' }}>
              USDC wallet on Arc
            </span>
          )
        )}
      </div>
    </div>
  )
}
