import type { CSSProperties } from 'react'

export const glass = {
  card: {
    background: 'var(--surface)',
    backdropFilter: 'blur(20px) saturate(140%)',
    WebkitBackdropFilter: 'blur(20px) saturate(140%)',
    border: '1px solid var(--line)',
    boxShadow: 'var(--card-shadow)',
  } as CSSProperties,
  inner: {
    background: 'var(--surface)',
    border: '1px solid var(--line)',
  } as CSSProperties,
  pill: {
    background: 'var(--surface-2)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    border: '1px solid var(--line)',
  } as CSSProperties,
}

export const primaryButton =
  'w-full min-h-12 rounded-2xl px-4 py-3.5 text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100'

/** One accent for every primary action. Pale blue with dark text on dark, navy with white text on light. */
const ACCENT = 'var(--accent)'
export const gradients = {
  send: ACCENT,
  receive: ACCENT,
  deposit: ACCENT,
  withdraw: ACCENT,
  locked: 'var(--surface-2)',
  brand: ACCENT,
} as const

const SOFT = '0 6px 18px var(--accent-glow)'
export const shadows = {
  card: 'var(--card-shadow)',
  send: SOFT,
  receive: SOFT,
  deposit: SOFT,
  withdraw: SOFT,
} as const

/** Quiet translucent surface for chips sitting directly on the dark canvas. */
export const darkGlass: CSSProperties = {
  background: 'var(--surface-2)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
  border: '1px solid var(--line)',
}
