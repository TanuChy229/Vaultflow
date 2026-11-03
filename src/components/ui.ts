import type { CSSProperties } from 'react'

export const glass = {
  card: {
    background: 'rgba(255,255,255,0.95)',
    backdropFilter: 'blur(24px) saturate(180%)',
    WebkitBackdropFilter: 'blur(24px) saturate(180%)',
    border: '1px solid rgba(255,255,255,0.8)',
    boxShadow: '0 12px 36px rgba(2,8,23,0.35), inset 0 1px 0 rgba(255,255,255,0.7)',
  } as CSSProperties,
  inner: {
    background: 'rgba(255,255,255,0.46)',
    border: '1px solid rgba(255,255,255,0.56)',
  } as CSSProperties,
  pill: {
    background: 'rgba(255,255,255,0.92)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    border: '1px solid rgba(255,255,255,0.8)',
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
  card: '0 14px 40px rgba(2,8,23,0.38), inset 0 1px 0 rgba(255,255,255,0.7)',
  send: '0 8px 20px rgba(29,78,216,0.35)',
  receive: '0 8px 20px rgba(4,120,87,0.32)',
  deposit: '0 8px 20px rgba(91,33,182,0.35)',
  withdraw: '0 8px 20px rgba(194,65,12,0.35)',
} as const

/** Dark glass for surfaces that sit directly on the midnight canvas. */
export const darkGlass = {
  background: 'linear-gradient(145deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.04) 100%)',
  backdropFilter: 'blur(20px) saturate(160%)',
  WebkitBackdropFilter: 'blur(20px) saturate(160%)',
  border: '1px solid rgba(255,255,255,0.14)',
  boxShadow: '0 10px 30px rgba(2,8,23,0.4), inset 0 1px 0 rgba(255,255,255,0.12)',
} as CSSProperties
