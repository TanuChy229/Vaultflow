import { useMemo } from 'react'

/**
 * Circular identicon derived deterministically from the wallet address (same address, same picture).
 * It is a visual fingerprint only; it carries no balance or identity claim.
 */
export function Avatar({ address, size = 40, ring = false }: { address?: string; size?: number; ring?: boolean }) {
  const art = useMemo(() => {
    const hex = (address ?? '0x0').toLowerCase().replace(/^0x/, '').padEnd(40, '0')
    const n = (i: number, len = 2) => parseInt(hex.slice(i, i + len), 16)
    const h1 = (n(0, 3) % 360)
    const h2 = (h1 + 40 + (n(3, 2) % 80)) % 360
    const fg = `hsl(${h1} 78% 60%)`
    const bg0 = `hsl(${h2} 70% 22%)`
    const bg1 = `hsl(${h1} 65% 14%)`
    // 5x5 grid mirrored left-right, filled by address bits.
    const cells: [number, number][] = []
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        if (n(6 + row * 3 + col, 1) % 2 === 0) {
          cells.push([col, row])
          if (col < 2) cells.push([4 - col, row])
        }
      }
    }
    return { fg, bg0, bg1, cells }
  }, [address])

  const gid = `av-${(address ?? 'none').slice(2, 10)}`
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full"
      style={{ width: size, height: size, boxShadow: ring ? '0 0 0 3px rgba(34,211,238,0.55), 0 6px 16px rgba(11,36,71,0.25)' : '0 2px 8px rgba(11,36,71,0.2)' }}
      aria-hidden
    >
      <svg width={size} height={size} viewBox="0 0 50 50">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={art.bg0} />
            <stop offset="1" stopColor={art.bg1} />
          </linearGradient>
        </defs>
        <rect width="50" height="50" fill={`url(#${gid})`} />
        {art.cells.map(([c, r]) => (
          <rect key={`${c}-${r}`} x={5 + c * 8} y={5 + r * 8} width="8" height="8" rx="2" fill={art.fg} opacity="0.92" />
        ))}
      </svg>
    </span>
  )
}
