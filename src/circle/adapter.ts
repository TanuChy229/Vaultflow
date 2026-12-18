import { createViemAdapterFromProvider } from '@circle-fin/adapter-viem-v2'
import { numberToHex, type Chain, type EIP1193Provider } from 'viem'
import type { Connector } from 'wagmi'
import { ALL_CIRCLE_CHAINS } from './chains'

type Send = (args: { method: string; params?: unknown }) => Promise<unknown>

const isUnrecognizedChain = (error: unknown) => {
  const e = error as { code?: number; data?: { originalError?: { code?: number } } }
  return e?.code === 4902 || e?.data?.originalError?.code === 4902
}

/**
 * Wraps a wallet provider so switching to a chain the wallet does not know yet adds it first (error 4902),
 * instead of failing after a burn has already happened. Chain parameters come from viem, never from user input.
 */
export function withAddChainFallback(provider: EIP1193Provider, chains: readonly Chain[] = ALL_CIRCLE_CHAINS): EIP1193Provider {
  const send = provider.request.bind(provider) as Send
  const request = (async (args: { method: string; params?: unknown }) => {
    try {
      return await send(args)
    } catch (error) {
      if (args.method !== 'wallet_switchEthereumChain' || !isUnrecognizedChain(error)) throw error
      const [{ chainId }] = args.params as [{ chainId: string }]
      const chain = chains.find((x) => x.id === Number(chainId))
      if (!chain) throw error
      await send({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: numberToHex(chain.id),
            chainName: chain.name,
            nativeCurrency: chain.nativeCurrency,
            rpcUrls: [...chain.rpcUrls.default.http],
            blockExplorerUrls: chain.blockExplorers ? [chain.blockExplorers.default.url] : undefined,
          },
        ],
      })
      return send(args)
    }
  }) as EIP1193Provider['request']

  return new Proxy(provider, {
    get(target, prop) {
      if (prop === 'request') return request
      const value = Reflect.get(target, prop, target) as unknown
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value
    },
  })
}

/** Builds a Circle SDK adapter from the connected browser wallet. Pass `sourceChain` to move the wallet there first. */
export async function createWalletAdapter(connector: Connector, sourceChain?: Chain) {
  const provider = withAddChainFallback((await connector.getProvider()) as EIP1193Provider)
  if (sourceChain) await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: numberToHex(sourceChain.id) }] })
  return createViemAdapterFromProvider({ provider })
}
