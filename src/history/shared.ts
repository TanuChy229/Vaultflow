import { Scheduler } from './rpc'

/**
 * The single request queue for all history work (wallet, vault, receipts, decimals checks).
 * One shared instance guarantees requests never overlap and are always spaced out.
 */
export const historyScheduler = new Scheduler(300)
