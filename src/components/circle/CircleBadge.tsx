/** Small "Circle" product chip used across the Circle screens. */
export function CircleBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: 'var(--accent-soft)', color: 'var(--accent-hover)' }}>
      <svg viewBox="0 0 16 16" className="size-3" aria-hidden>
        <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="2.4" strokeDasharray="30 9" strokeLinecap="round" />
      </svg>
      {label}
    </span>
  )
}
