import type { LucideIcon } from 'lucide-react'

interface Props {
  icon: LucideIcon
  /** Light and dark stops of the tile, plus the glow color under it. */
  hi: string
  lo: string
  glow: string
  size?: number
}

/** 3D-inspired icon: a back plate, a beveled glossy tile, and an icon with a soft drop shadow. */
export function Icon3D({ icon: Icon, hi, lo, glow, size = 56 }: Props) {
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} aria-hidden>
      <span className="absolute inset-0 translate-x-1 translate-y-1.5 -rotate-6 rounded-2xl opacity-45" style={{ background: lo, filter: 'blur(1px)' }} />
      <span
        className="relative flex size-full items-center justify-center rounded-2xl"
        style={{
          background: `linear-gradient(145deg, ${hi} 0%, ${lo} 100%)`,
          boxShadow: `inset 0 2px 0 rgba(255,255,255,0.6), inset 0 -5px 9px rgba(0,0,0,0.28), 0 10px 20px ${glow}`,
        }}
      >
        <span className="pointer-events-none absolute inset-x-1.5 top-1 h-1/3 rounded-xl" style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.45), rgba(255,255,255,0))' }} />
        <Icon className="relative size-[52%] text-white" strokeWidth={2.3} style={{ filter: 'drop-shadow(0 3px 3px rgba(0,0,0,0.4))' }} />
      </span>
    </span>
  )
}
