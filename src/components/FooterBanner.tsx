/** Quiet brand line closing the Home screen. Decorative copy only; it makes no balance or status claim. */
export function FooterBanner() {
  return (
    <section className="px-1 pt-3 text-center" aria-label="VaultFlow">
      <p className="display text-base font-semibold" style={{ color: 'var(--ink-2)' }}>
        Build. Transact. Grow.
      </p>
      <p className="mt-1 text-[11px] uppercase tracking-[0.14em]" style={{ color: 'var(--subtle)' }}>
        Powered by Arc.
      </p>
    </section>
  )
}
