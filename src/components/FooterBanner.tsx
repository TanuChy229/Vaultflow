import { Sparkles } from 'lucide-react'

/** Brand banner closing the Home screen. Purely decorative copy; it makes no balance or status claim. */
export function FooterBanner() {
  return (
    <section
      className="relative overflow-hidden rounded-[28px] px-5 py-6 text-white"
      style={{ background: 'linear-gradient(120deg, #0a2470 0%, #4c1d95 55%, #0e7490 100%)', boxShadow: '0 0 0 1px rgba(255,255,255,0.18), 0 18px 44px rgba(76,29,149,0.4), inset 0 1px 0 rgba(255,255,255,0.25)' }}
      aria-label="VaultFlow"
    >
      <span className="pointer-events-none absolute -left-10 -top-12 size-44 rounded-full" style={{ background: 'radial-gradient(circle, rgba(34,211,238,0.4) 0%, transparent 70%)' }} aria-hidden />
      <span className="pointer-events-none absolute -bottom-14 -right-8 size-48 rounded-full" style={{ background: 'radial-gradient(circle, rgba(244,81,30,0.35) 0%, transparent 70%)' }} aria-hidden />
      <div className="relative">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-cyan-200">
          <Sparkles className="size-3.5" aria-hidden /> VaultFlow
        </p>
        <p className="display mt-2 text-2xl font-bold leading-tight text-balance min-[380px]:text-[28px]">
          Build. Transact. <span style={{ background: 'linear-gradient(90deg, #67e8f9, #a7f3d0)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>Grow.</span>
        </p>
        <p className="mt-2 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold" style={{ background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.25)' }}>
          Powered by Arc.
        </p>
      </div>
    </section>
  )
}
