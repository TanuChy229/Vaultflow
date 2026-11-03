# Morpho vaults (external vault) in VaultFlow

The Home screen has an **Earn with Morpho** card. It lets a connected wallet deposit USDC into, and withdraw USDC from, an external
Morpho Vault V2 on Arc Mainnet. Morpho is not available on Arc Testnet, so the card says so there.

## How it works

- **Vault list:** read from Morpho's public API (`api.morpho.org`) for chain 5042, listed vaults whose asset is the official Arc USDC.
  No vault address is hardcoded and none is preselected. You choose one; the choice is saved in your browser only.
- **Transactions:** built by the official `@morpho-org/morpho-sdk`, which re-reads the vault onchain, applies share-price slippage bounds
  and routes through Morpho's audited VaultBundlesV1 contract.
- **Approvals:** the SDK asks for unlimited approvals. The app replaces them with an approval for exactly the amount needed
  (USDC for a deposit, vault shares for a withdrawal), then sends the transaction. Before sending it runs a dry run (`eth_call`) so a revert
  shows a clear message instead of costing gas.
- **Full exits:** withdrawing your entire position redeems all shares, so no dust is left.
- **Balances:** your position is read from the vault contract itself (`balanceOf`, `convertToAssets`). Nothing is simulated.

## Risks shown in the app

The vault is run by a third-party curator and is not audited by VaultFlow. Smart contract, borrower, curator and liquidity risk apply.
Withdrawals need free liquidity in the vault, so a large position may only be partly withdrawable at a given time.

## Testing

`scripts/test-morpho-fork.ts` runs deposit, partial withdraw and full redeem with the same SDK calls and exact approvals on a local anvil fork of Arc
mainnet (no real funds). Plain anvil cannot run Arc's USDC (it calls a native-coin precompile), so `scripts/morpho-fork-prep.ts` swaps in a standard
6-decimal ERC-20 for USDC inside the fork only. Morpho's contracts are the real deployed ones.
