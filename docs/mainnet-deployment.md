# VaultFlow: Arc Mainnet Deployment Guide

Arc Studio does not deploy to, sign for, or fund anything on mainnet. You run every mainnet step yourself, from your own wallet, outside Arc Studio. Mainnet transactions use real USDC and cannot be reversed.

## Verified network facts

| Item | Value | Source |
| --- | --- | --- |
| Network | Arc (mainnet) | `src/onchain-facts.ts` |
| Chain ID | 5042 (`0x13b2`) | Confirmed by `eth_chainId` on the RPC below |
| RPC | `https://rpc.mainnet.arc.io` | `src/onchain-facts.ts` |
| Explorer | `https://explorer.arc.io` | `src/onchain-facts.ts` |
| USDC (ERC-20, 6 decimals) | `0x3600000000000000000000000000000000000000` | `src/onchain-facts.ts` |
| Gas token | USDC (18 decimals natively, one balance with the ERC-20 view) | Arc docs |

## Contract status

| Check | Result |
| --- | --- |
| Unit, fuzz, invariant and failed-token-transfer tests | 112 passed, 0 failed (`bun run contracts:test`) |
| Static analysis (Slither) | 0 findings |
| Automated security review (two independent passes, deepest level) | No material findings |
| Deployed, source-verified and exercised on Arc Testnet | Yes. 40 integration checks passed on a fork of Arc Testnet. Address in `contracts/deployments.json` |
| Onchain bytecode vs. compiled artifact | Identical except the 7 bytes of the USDC immutable |
| Independent professional audit | **Not done. Required before enabling mainnet deposits.** |

The automated review is not a substitute for a paid third-party audit.

## Constructor parameters

`constructor(address initialOwner, address usdc_, uint256 initialTotalCap, uint256 initialUserCap)`

| Parameter | Mainnet value | Notes |
| --- | --- | --- |
| `initialOwner` | **Your own wallet (you must supply it)** | Pause and caps only. Never a placeholder. |
| `usdc_` | `0x3600000000000000000000000000000000000000` | Arc USDC token (ERC-20 view, 6 decimals). The vault is a different contract at a different address. |
| `initialTotalCap` | e.g. `10000000000` | 10,000 USDC, in 6-decimal base units |
| `initialUserCap` | e.g. `1000000000` | 1,000 USDC |

The ABI is published at `contracts/abi/VaultFlow.abi.json`. Deployed addresses are recorded in `contracts/deployments.json` (the `arc-mainnet` entry stays `null` until you really deploy).

## Estimated cost

Foundry's simulation of the deployment script estimated 1,493,766 gas (testnet run). The mainnet node reported a gas price of 25 gwei when this was written.

1,493,766 gas x 25 gwei = about 0.037 USDC. The estimate moves with the gas price, so treat it as a ballpark. Fund the deployer with at least 0.1 USDC for headroom, because fees move. Arc's mempool enforces a 20 gwei minimum `maxFeePerGas`.

## What you need before deploying

1. A deployer wallet holding at least 0.1 USDC on Arc mainnet (USDC is the gas token, so no other token is needed).
2. The owner address (`VAULTFLOW_OWNER`). It can pause deposits and change caps, and nothing else. Use a hardware wallet or multisig. Ownership transfers are two-step (`transferOwnership`, then `acceptOwnership`). Renouncing is disabled.
3. Launch caps. Start small and raise them with `setCaps` after the independent audit. Amounts are in USDC base units (6 decimals): `10000000000` = 10,000 USDC.
4. Foundry installed (`forge`, `cast`). Arc also publishes an Arc-specific Foundry fork if you want to simulate locally with Arc's rules.

## What you approve in your wallet, and what it costs

- **One transaction: the contract deployment.** `forge script ... --broadcast` signs it with your keystore (it asks for your keystore password) or with a hardware wallet if you add `--ledger` (you confirm on the device). Nothing is sent until you run the `--broadcast` command.
- **Gas:** paid in USDC from the deployer. Roughly 0.032 USDC; keep at least 0.1 USDC on the deployer.
- **Source verification** (`forge verify-contract`) is free and sends no transaction.
- Later, each user transaction in the app asks for its own wallet approval: an exact-amount USDC approval, then the deposit; or a single withdraw or send.

## Checklist

- [ ] Independent audit completed and findings resolved
- [ ] Owner address checked character by character, and you control it
- [ ] Caps agreed (suggested launch: total 10,000 USDC, per account 1,000 USDC)
- [ ] USDC address confirmed against the Arc contract addresses page
- [ ] Deployer imported into a Foundry keystore (never paste a private key into a command or chat)
- [ ] Dry run (no `--broadcast`) succeeds and prints the values you expect
- [ ] Deploy, then verify source on the explorer
- [ ] Read back `owner()`, `usdc()`, `totalCap()`, `userCap()` from the deployed address
- [ ] Run `scripts/verify-deployment.ts --tx ... --write-env`, restart the dev server
- [ ] Test with a tiny deposit and withdrawal before announcing anything
- [ ] Only then set `VITE_VAULTFLOW_MAINNET_ENABLED=true`

## Guided deployment (recommended)

Run this on your own machine. Copy `contracts/deploy.env.example` to `contracts/deploy.env` and fill in your owner address, caps and signer, then:

```bash
bash scripts/deploy-vaultflow.sh mainnet
```

It confirms the RPC reports chain 5042, prints a summary, runs a dry run, and only broadcasts after you type `DEPLOY TO MAINNET`. Afterwards it reads the contract address from the receipt, verifies it, and submits source verification. The manual commands below do the same steps one at a time.

## Manual commands

```bash
# 1. One-time: store your deployer key in an encrypted keystore (prompts for the key and a password)
cast wallet import vaultflow-deployer --interactive

# 2. Parameters (replace the owner with your own address)
export VAULTFLOW_OWNER=0xYOUR_OWNER_ADDRESS
export VAULTFLOW_USDC=0x3600000000000000000000000000000000000000
export VAULTFLOW_TOTAL_CAP=10000000000   # 10,000 USDC
export VAULTFLOW_USER_CAP=1000000000     # 1,000 USDC

# 3. Dry run: simulates against mainnet, sends nothing
forge script contracts/script/DeployVaultFlow.s.sol:DeployVaultFlow \
  --rpc-url https://rpc.mainnet.arc.io \
  --account vaultflow-deployer

# 4. Real deployment: sends a transaction and spends USDC
forge script contracts/script/DeployVaultFlow.s.sol:DeployVaultFlow \
  --rpc-url https://rpc.mainnet.arc.io \
  --account vaultflow-deployer \
  --broadcast

# 5. Verify the source on the explorer (Blockscout)
forge verify-contract <DEPLOYED_ADDRESS> contracts/VaultFlow.sol:VaultFlow \
  --chain-id 5042 \
  --verifier blockscout --verifier-url https://explorer.arc.io/api/ \
  --constructor-args $(cast abi-encode "constructor(address,address,uint256,uint256)" \
    $VAULTFLOW_OWNER $VAULTFLOW_USDC $VAULTFLOW_TOTAL_CAP $VAULTFLOW_USER_CAP)
```

The deployment script refuses to run on any chain other than Arc mainnet or Arc testnet, and rejects a zero owner, a USDC address with no code, and invalid caps.

## After the deployment transaction confirms: verify and connect

Do not type the contract address by hand. Take it from the deployment receipt with the verification script. It only reads the chain and never sends a transaction:

```bash
# Uses the receipt of your deployment transaction (the hash `forge script` prints)
bun run scripts/verify-deployment.ts --tx <DEPLOY_TX_HASH> --chain 5042

# If a smart-contract wallet or multisig deployed it, there is no direct receipt address, so use:
bun run scripts/verify-deployment.ts --address <DEPLOYED_ADDRESS> --chain 5042
```

It checks that the RPC reports chain 5042, the receipt succeeded, the code at the address equals the compiled VaultFlow (the USDC slot is masked), the vault's token is the official Arc USDC, and every function the app reads answers. It also looks up the explorer's source verification. Only when everything passes does it print `VERIFIED`.

Then connect the app. This appends the address and deploy block from the receipt to `.env`:

```bash
bun run scripts/verify-deployment.ts --tx <DEPLOY_TX_HASH> --chain 5042 --write-env
```

Restart the dev server so Vite reloads `.env`. The app repeats the same bytecode, token and function checks in the browser on every load. If any check fails, the vault stays "not live" and Deposit and Withdraw stay off, whatever is in `.env`.

Once verified, Withdraw turns on. **Deposits stay off** while `VITE_VAULTFLOW_MAINNET_ENABLED` is `false`. Set it to `true` yourself only after the independent audit and your own small mainnet test.

## Trust model (what the owner can and cannot do)

- Can: pause deposits and in-vault sends, change the caps, rescue unrelated ERC-20 tokens sent to the contract by mistake.
- Cannot: move user USDC, block withdrawals, rescue USDC, upgrade the contract, or renounce ownership.
- Residual risk: Circle, as the USDC issuer, can block (blocklist) an address at the token level. The vault cannot override that.

## Manual steps you must complete (nothing here is done for you)

1. Get an independent professional audit and resolve its findings.
2. Choose and double-check your owner address (hardware wallet or multisig recommended).
3. Fund the deployer with at least 0.1 USDC on Arc mainnet.
4. Import the deployer key into a Foundry keystore on your own machine.
5. Run the dry run, then the real deployment, from your own machine (commands above).
6. Verify the source on the explorer and confirm it shows as verified.
7. Read back `owner()`, `usdc()`, `totalCap()`, `userCap()` from the deployed address.
8. Send the deployed address and deploy block to Arc Studio (or edit `.env` yourself) to connect the app.
9. Smoke test with a tiny deposit and withdrawal on mainnet.
10. Set `VITE_VAULTFLOW_MAINNET_ENABLED=true` only after steps 1 to 9.

Until step 6 is done, Arc Mainnet deployment is **not complete**, and this project does not claim it is.
