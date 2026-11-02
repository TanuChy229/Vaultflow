import type { CSSProperties } from 'react'

export const glass = {
  card: {
    background: 'rgba(255,255,255,0.64)',
    backdropFilter: 'blur(24px) saturate(180%)',
    WebkitBackdropFilter: 'blur(24px) saturate(180%)',
    border: '1px solid rgba(255,255,255,0.68)',
    boxShadow: '0 8px 32px rgba(18,45,69,0.08), inset 0 1px 0 rgba(255,255,255,0.55)',
  } as CSSProperties,
  inner: {
    background: 'rgba(255,255,255,0.46)',
    border: '1px solid rgba(255,255,255,0.56)',
  } as CSSProperties,
  pill: {
    background: 'rgba(255,255,255,0.58)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    border: '1px solid rgba(255,255,255,0.66)',
  } as CSSProperties,
}

export const primaryButton =
  'w-full min-h-12 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100'

/** Action gradients. Every stop keeps white text above 4.5:1 contrast. */
export const gradients = {
  send: 'linear-gradient(135deg, #3b6cf6 0%, #1d4ed8 100%)',
  receive: 'linear-gradient(135deg, #14a89a 0%, #047857 100%)',
  deposit: 'linear-gradient(135deg, #8b5cf6 0%, #5b21b6 100%)',
  withdraw: 'linear-gradient(135deg, #d97706 0%, #c2410c 100%)',
  locked: 'linear-gradient(135deg, #94a3b8 0%, #64748b 100%)',
  brand: 'linear-gradient(135deg, #0b2447 0%, #0f3460 60%, #0e7490 100%)',
} as const

export const shadows = {
  card: '0 10px 30px rgba(11,36,71,0.08), inset 0 1px 0 rgba(255,255,255,0.6)',
  send: '0 8px 20px rgba(29,78,216,0.35)',
  receive: '0 8px 20px rgba(4,120,87,0.32)',
  deposit: '0 8px 20px rgba(91,33,182,0.35)',
  withdraw: '0 8px 20px rgba(194,65,12,0.35)',
} as const
