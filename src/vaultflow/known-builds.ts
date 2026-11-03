import { EXPECTED_RUNTIME } from './expected-code'

/** A compiled form of the audited-source VaultFlow whose executable code the app accepts. */
export interface KnownBuild {
  label: string
  /** keccak256 of the runtime code with the metadata trailer removed and the immutable (USDC) slots zeroed. */
  codehash: `0x${string}`
  /** Runtime length in bytes without the metadata trailer. */
  length: number
  immutableRanges: readonly (readonly [number, number])[]
}

/**
 * The same contracts/VaultFlow.sol compiled two ways. Both are accepted because the executable code is
 * identical in behaviour; they differ only in compiler settings. Anything else is rejected.
 */
export const KNOWN_BUILDS: readonly KnownBuild[] = [
  { label: 'Project build (solc 0.8.28, optimizer 200 runs)', ...EXPECTED_RUNTIME },
  {
    // Compiled from the flattened source in Remix: solc 0.8.34, optimizer off. Reproduced locally and matched
    // against the vault deployed at 0xD60d8f0f451966276063Cb9a2B23c07BF6A8b59A on Arc Mainnet.
    label: 'Remix build (solc 0.8.34, optimizer off)',
    codehash: '0x5fefc4ee84179f15aaf4cc718f8a4b3888afd889a389072a074a7cb2a7766f8c',
    length: 7714,
    immutableRanges: [[917, 32], [1290, 32], [1968, 32], [2227, 32], [2299, 32], [3727, 32], [5000, 32]],
  },
]
