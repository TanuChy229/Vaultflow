# VaultFlowPay: deployment guide

VaultFlowPay is an immutable, pass-through USDC payment contract. A payer approves USDC, then calls
`pay(to, amount, invoiceId, memo)`. The USDC moves straight from the payer to the recipient and the
contract emits a `PaymentMade` receipt. It never holds funds, has no owner or admin, takes no fee, and
cannot be paused or upgraded. Spec: `contracts/VaultFlowPay-design.md`.

**Status: tested and live on Arc Testnet. NOT deployed to Arc Mainnet. NOT independently audited.**

## What was checked (all on Arc Testnet, none on mainnet)

- 72 contract tests for VaultFlowPay (184 across the project), including fuzz and invariant tests.
- Slither: 0 findings.
- Two automated security reviews at the deepest level. They found two issues, both fixed and re-reviewed clean: an outsider
  could pay an invoice first and block the real payer (invoice IDs are now unique per payer), and a missing error detail.
- Testnet deployment: `0xed9b484ffacbaedcdce549f93e1deec0658f9424`, source verified on the explorer,
  deployed code equal to the compiled contract.

## Behaviour you must know

- An invoice ID is payable once per (payer, recipient). Different payers can each pay the same ID, so a recipient must check
  the receipt's payer and amount, not just that it is paid.
- Invoice ID `0` means "no invoice": event only, repeatable.
- Memos are public and limited to 140 bytes. Recipient cannot be the payer or the contract.
- No rescue and no pause: tokens or native currency sent to the contract by mistake are unrecoverable, and nothing can stop
  payments if USDC itself misbehaves. Arc USDC blocklisted parties cannot pay or be paid (the transaction reverts).
- Deployment parameter: only the USDC token address. Official Arc USDC `0x3600000000000000000000000000000000000000`
  (the payment contract gets its own, separate address).

## Mainnet deployment (you run this, on your own machine)

Arc Studio cannot deploy to mainnet or sign for you. Estimated cost: about 746k gas, roughly 0.015 USDC at the current
20 gwei mainnet gas price. Keep at least 0.05 USDC on the deployer. USDC is the gas token.

1. Get an independent audit first.
2. `cast wallet import vaultflowpay-deployer --interactive` (stores your key encrypted; it never goes in a file or this chat).
3. Copy `contracts/deploy-pay.env.example` to `contracts/deploy-pay.env`, set `VAULTFLOWPAY_KEYSTORE_ACCOUNT` (or `VAULTFLOWPAY_SIGNER=ledger`).
4. `bash scripts/deploy-vaultflowpay.sh mainnet`
5. The script checks the RPC reports chain 5042, checks the USDC token has code and 6 decimals, then does a dry run that sends nothing.
6. It broadcasts only after you type `DEPLOY TO MAINNET`. Your one approval is the deployment transaction (keystore password, or on-device if Ledger).
7. It then reads the contract address from the receipt, runs `scripts/verify-pay-deployment.ts` (code equals compiled contract, token is the official USDC, `pay(0)` rejects as expected), and submits source verification to Arc Explorer.
8. Do a small real payment between two wallets you control and check the receipt.

Verify any address at any time (read-only):
`bun run scripts/verify-pay-deployment.ts --tx <deploymentTxHash> --chain 5042`

The address and transaction hash are known only after step 6 succeeds. Until then there is no mainnet address.

## Deploying with Remix (browser wallet)

Use `remix/VaultFlowPay.flat.sol`. It is a single file with every import included, so Remix needs no downloads. Compiled with
the settings below it produces the same executable code as the tested contract (checked: identical apart from the metadata hash).

1. Open https://remix.ethereum.org, create `VaultFlowPay.sol`, paste the whole flat file.
2. Solidity compiler tab: version **0.8.28**, EVM version **cancun**, optimization **enabled, 200 runs**. Compile.
3. Add Arc Mainnet to your wallet: network name Arc, RPC `https://rpc.mainnet.arc.io`, chain ID `5042`, currency symbol `USDC`, explorer `https://explorer.arc.io`. Confirm the wallet shows chain 5042.
4. Deploy tab: environment **Injected Provider**, account your deployer wallet, contract **VaultFlowPay**.
5. Constructor `usdc_` = `0x3600000000000000000000000000000000000000`. Check it character by character, then click **transact**.
6. Your wallet shows one transaction: contract creation, gas paid in USDC. Approve only if the network is Arc (5042) and the amount is a few cents.
7. When it confirms, copy the **transaction hash** from the wallet or Remix. The contract address is in the receipt.
8. Check it: `bun run scripts/verify-pay-deployment.ts --tx <hash> --chain 5042` (needs `forge build` first).
9. Verify the source in Arc Explorer: contract page, Verify and Publish, single file, compiler 0.8.28, optimizer 200 runs, EVM cancun, paste the flat file, constructor argument `0x3600000000000000000000000000000000000000` ABI-encoded (`000000000000000000000000` + `3600000000000000000000000000000000000000` = 64 hex characters).

## Using the contract in the app

The Send sheet has a **Pay with receipt** tab. It pays through VaultFlowPay: you enter a recipient, amount, optional invoice ID
(text is hashed with keccak256, or paste a 32-byte 0x value, or press Random) and an optional memo. If your USDC allowance is short, the app first asks you to
approve exactly the payment amount (never unlimited), then sends the payment. The app only enables it after checking the configured
address onchain: it must contain a known VaultFlowPay build, use the official USDC, and reject a zero-amount `pay`.

Configuration (public values, in `.env`): `VITE_VAULTFLOWPAY_ADDRESS_5042` for Arc Mainnet and `VITE_VAULTFLOWPAY_ADDRESS_5042002` for Arc Testnet.
Testnet is already set. For mainnet, after your Remix deployment confirms:

`bun run scripts/verify-pay-deployment.ts --tx <deploymentTxHash> --chain 5042 --write-env`

then restart the dev server. Until then the tab shows that the payment contract is not deployed on mainnet.
