/** Official Circle and Arc documentation. Links only; nothing here is fetched or simulated. */
export interface Resource {
  label: string
  description: string
  href: string
}

export const RESOURCES: readonly Resource[] = [
  { label: 'Circle Developer Console', description: 'Create API keys, manage wallets and view usage.', href: 'https://console.circle.com' },
  { label: 'Circle developer docs', description: 'Guides and API references for every Circle product.', href: 'https://developers.circle.com' },
  { label: 'Arc documentation', description: 'Network details, contract addresses and tooling for Arc.', href: 'https://docs.arc.io' },
  { label: 'USDC', description: 'What USDC is and where it is issued.', href: 'https://developers.circle.com/stablecoins/what-is-usdc' },
  { label: 'CCTP V2', description: 'Burn-and-mint cross-chain USDC transfers.', href: 'https://developers.circle.com/cctp' },
  { label: 'Gateway', description: 'One unified USDC balance across chains.', href: 'https://developers.circle.com/gateway' },
  { label: 'Circle Wallets', description: 'Developer-controlled, user-controlled and modular wallets.', href: 'https://developers.circle.com/wallets' },
  { label: 'Paymaster', description: 'Pay gas fees in USDC with smart accounts.', href: 'https://developers.circle.com/paymaster' },
  { label: 'Circle Contracts', description: 'Deploy, import and monitor smart contracts.', href: 'https://developers.circle.com/contracts' },
  { label: 'Circle Payments Network', description: 'Stablecoin payments network for financial institutions.', href: 'https://developers.circle.com/cpn' },
]
