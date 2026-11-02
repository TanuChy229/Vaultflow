import { useSyncExternalStore } from 'react'
import type { Address, Hash } from 'viem'

/**
 * Transactions this browser session submitted (real hashes returned by the wallet).
 * Used to show pending and failed attempts, which never appear in event logs.
 */
export interface SessionTx {
  hash: Hash
  chainId: number
  account: Address
  label: string
  amount?: bigint
  status: 'pending' | 'confirmed' | 'failed'
  submittedAt: number
}

let txs: SessionTx[] = []
const listeners = new Set<() => void>()

function emit() {
  txs = [...txs]
  listeners.forEach((listener) => listener())
}

export function addSessionTx(tx: SessionTx) {
  txs = [tx, ...txs.filter((t) => t.hash !== tx.hash)].slice(0, 20)
  emit()
}

export function updateSessionTx(hash: Hash, status: SessionTx['status']) {
  txs = txs.map((t) => (t.hash === hash ? { ...t, status } : t))
  emit()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useSessionTxs(): SessionTx[] {
  return useSyncExternalStore(subscribe, () => txs)
}
