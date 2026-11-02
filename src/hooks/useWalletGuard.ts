import { useAccount, useSwitchChain } from 'wagmi'
import type { VaultNetwork } from '@/vaultflow/network'

/** Connection and network status of the wallet relative to the network selected in the app. */
export function useWalletGuard(network: VaultNetwork) {
  const { address, isConnected, isConnecting, isReconnecting, chainId } = useAccount()
  const { switchChain, isPending: isSwitching } = useSwitchChain()
  const wrongChain = isConnected && chainId !== network.chainId
  return {
    address,
    isConnected,
    isConnecting: isConnecting || isReconnecting,
    walletChainId: chainId,
    wrongChain,
    isSwitching,
    switchToTarget: () => switchChain({ chainId: network.chainId }),
  }
}
