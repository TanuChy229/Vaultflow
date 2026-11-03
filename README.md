# VaultFlow

A USDC wallet and vault for Arc. Connect a wallet to send and receive USDC, deposit into and withdraw from your VaultFlow vault, send to other vault users, and follow your history with live balances read from the blockchain.

Built with [Arc Studio](https://studio.arc.io)

## Features

- Connect a browser wallet, with a clear warning and one-tap switch when it is on the wrong network
- Send USDC from your wallet, or from your vault with a public note
- Receive with your address or a payment link
- Deposit and withdraw, with per-account and total limits shown up front
- Live balances and transaction history with explorer links
- Switch between Arc Mainnet and Arc Testnet
- Wallet profile with avatar, copyable address and connection status
- Bottom navigation: Home, Activity, Profile and Settings, built for phones

Mainnet deposits are off until the contract has been independently audited. See `docs/mainnet-deployment.md`.

## Tech stack

React, Vite, TypeScript, Tailwind CSS, wagmi, viem, ConnectKit, Solidity (Foundry, OpenZeppelin).

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://book.getfoundry.sh).

```bash
bun install
bun run dev              # start the app
bun run check            # lint and typecheck
bun run contracts:build  # compile the contract
bun run contracts:test   # run the contract tests
bun run scripts/check-balance.ts <address> [chainId]   # read-only balance check against the Arc RPC
bun run scripts/verify-deployment.ts --tx <hash> [--chain 5042]   # read-only check of a deployed vault
bun run scripts/test-history.ts <address> [chainId]    # live, read-only test of transaction history retrieval
```

### Environment variables

Public values only. Never put a private key or API secret in `.env` for the frontend.

| Name | Purpose |
| --- | --- |
| `VITE_VAULTFLOW_ADDRESS_5042002` | VaultFlow contract on Arc Testnet |
| `VITE_VAULTFLOW_DEPLOY_BLOCK_5042002` | Block the testnet contract was deployed in (history starts here) |
| `VITE_VAULTFLOW_ADDRESS_5042` | VaultFlow contract on Arc Mainnet (leave empty until deployed) |
| `VITE_VAULTFLOW_DEPLOY_BLOCK_5042` | Block the mainnet contract was deployed in |
| `VITE_VAULTFLOW_MAINNET_ENABLED` | `true` turns on mainnet deposits. Keep `false` until audited |

## Deploying the contract

See `docs/mainnet-deployment.md` for the network facts, checklist, cost estimate, and exact commands. You deploy from your own wallet; keys never go in the app.

## Payment contract

Optional environment variables: `VITE_VAULTFLOWPAY_ADDRESS_5042` and `VITE_VAULTFLOWPAY_ADDRESS_5042002` (public addresses of your deployed VaultFlowPay payment contract on Arc Mainnet and Arc Testnet). When set and verified onchain, the Send sheet offers Pay with receipt (invoice ID and memo).

## Morpho vaults

On Arc Mainnet the Home screen offers **Earn with Morpho**: pick a listed USDC vault from Morpho's API, then deposit and withdraw through your wallet. No extra environment variables are needed. See `docs/morpho-vaults.md`.

## Theme

VaultFlow ships a dark and a light theme. Use the sun/moon button in the top bar or Settings > Appearance (System, Light, Dark). The choice is stored in your browser. All colors are CSS variables in `src/index.css`.
