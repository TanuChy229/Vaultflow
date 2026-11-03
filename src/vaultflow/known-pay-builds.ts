import type { KnownBuild } from './known-builds'

/**
 * contracts/VaultFlowPay.sol compiled with the settings below. All are accepted because the executable code is the
 * same source; they differ only in compiler version and optimizer. Hashes ignore the metadata trailer and the USDC
 * immutable slots. Anything else is rejected.
 */
export const KNOWN_PAY_BUILDS: readonly KnownBuild[] = [
  {
    label: 'Optimized build (solc 0.8.28 or 0.8.34, optimizer 200 runs)',
    codehash: '0x570cf38ba607f6135d163e4d27f49481eca857352c33e483d83f58de3cc5263d',
    length: 2166,
    immutableRanges: [[83, 32], [1010, 32], [1132, 32], [1205, 32]],
  },
  {
    label: 'Remix default build (solc 0.8.34, optimizer off)',
    codehash: '0xddf9f98a4ee92d0ddab611c2552fc0079411bb6f224864a1acc74f2b5eef4a00',
    length: 4553,
    immutableRanges: [[234, 32], [1356, 32], [1516, 32], [1588, 32]],
  },
]
