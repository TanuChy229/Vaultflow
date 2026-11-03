import { ConnectKitProvider } from 'connectkit'
import type { ReactNode } from 'react'
import { Toaster } from 'sonner'
import { useTheme } from '@/hooks/useTheme'

/** Keeps the wallet modal and toasts in the same theme as the app. */
export function ThemedProviders({ children }: { children: ReactNode }) {
  const { theme } = useTheme()
  return (
    <ConnectKitProvider mode={theme}>
      {children}
      <Toaster position="top-center" theme={theme} />
    </ConnectKitProvider>
  )
}
