import { AppKit } from '@circle-fin/app-kit'
import { createViemAdapterFromProvider } from '@circle-fin/adapter-viem-v2'
import { numberToHex, type EIP1193Provider } from 'viem'

/** One Circle App Kit instance for the whole app. Bridge and unified balance need no kit key. */
let instance: AppKit | undefined
export function getKit(): AppKit {
  instance ??= new AppKit()
  return instance
}

export type CircleChain = ReturnType<AppKit['getSupportedChains']>[number]
export type EvmChain = Extract<CircleChain, { type: 'evm' }>

/** EVM chains Circle supports for CCTP on the given network type. Chain data comes from the SDK registry, never hardcoded. */
export function cctpEvmChains(testnet: boolean): EvmChain[] {
  return getKit()
    .getSupportedChains()
    .filter((c): c is EvmChain => c.type === 'evm' && c.isTestnet === testnet && Boolean(c.cctp))
}

export function findChain(id: string): EvmChain | undefined {
  return getKit()
    .getSupportedChains()
    .find((c): c is EvmChain => c.type === 'evm' && String(c.chain) === id)
}

export const chainTitle = (c: Pick<CircleChain, 'name'> & { title?: string }) => c.title ?? c.name

export const explorerTx = (c: EvmChain, hash: string) => c.explorerUrl?.replace('{hash}', hash)
export const explorerOrigin = (c: EvmChain) => {
  try {
    return new URL(c.explorerUrl ?? '').origin
  } catch {
    return undefined
  }
}

const isUnrecognizedChain = (error: unknown) => {
  const e = error as { code?: number; data?: { originalError?: { code?: number } } }
  return e?.code === 4902 || e?.data?.originalError?.code === 4902
}

/** A wallet that lacks a chain rejects the switch with 4902. Add the chain from the SDK registry and retry. */
export function withAddChainFallback(provider: EIP1193Provider): EIP1193Provider {
  const send = provider.request.bind(provider) as (args: { method: string; params?: unknown }) => Promise<unknown>
  const request = (async (args: { method: string; params?: unknown }) => {
    try {
      return await send(args)
    } catch (error) {
      if (args.method !== 'wallet_switchEthereumChain' || !isUnrecognizedChain(error)) throw error
      const [{ chainId }] = args.params as [{ chainId: string }]
      const chain = getKit()
        .getSupportedChains()
        .find((c): c is EvmChain => c.type === 'evm' && c.chainId === Number(chainId))
      if (!chain) throw error
      await send({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: numberToHex(chain.chainId),
            chainName: chainTitle(chain),
            nativeCurrency: chain.nativeCurrency,
            rpcUrls: chain.rpcEndpoints,
            blockExplorerUrls: explorerOrigin(chain) ? [explorerOrigin(chain)] : undefined,
          },
        ],
      })
      return send(args)
    }
  }) as EIP1193Provider['request']
  return new Proxy(provider, {
    get(target, prop) {
      if (prop === 'request') return request
      const value: unknown = Reflect.get(target, prop, target)
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value
    },
  })
}

/** Switches the wallet to `chain` (adding it if needed), then returns a Circle adapter backed by that wallet. */
export async function adapterForChain(connector: { getProvider: () => Promise<unknown> }, chain?: EvmChain) {
  const provider = withAddChainFallback((await connector.getProvider()) as EIP1193Provider)
  if (chain) {
    const current = Number(await provider.request({ method: 'eth_chainId' }))
    if (current !== chain.chainId) {
      await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: numberToHex(chain.chainId) }] })
    }
  }
  return createViemAdapterFromProvider({ provider })
}
