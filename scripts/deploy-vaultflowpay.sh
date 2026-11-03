#!/usr/bin/env bash
# Guided VaultFlowPay deployment. Run this on YOUR machine, never in a shared environment.
#
#   bash scripts/deploy-vaultflowpay.sh mainnet   # dry run first, then asks you to type a confirmation to broadcast
#   bash scripts/deploy-vaultflowpay.sh testnet
#
# Nothing is sent until you type the confirmation phrase. The signing key stays in your Foundry keystore
# (password prompt) or on your hardware wallet (confirm on the device). It is never read from an env var.
#
# Configuration: copy contracts/deploy-pay.env.example to contracts/deploy-pay.env and fill it in.
set -euo pipefail

NETWORK="${1:-}"
case "$NETWORK" in
  mainnet) CHAIN_ID=5042;    RPC="https://rpc.mainnet.arc.io";  EXPLORER_API="https://explorer.arc.io/api/";         CONFIRM="DEPLOY TO MAINNET" ;;
  testnet) CHAIN_ID=5042002; RPC="https://rpc.testnet.arc.io";  EXPLORER_API="https://explorer.testnet.arc.io/api/"; CONFIRM="DEPLOY TO TESTNET" ;;
  *) echo "Usage: bash scripts/deploy-vaultflowpay.sh mainnet|testnet" >&2; exit 1 ;;
esac

ENV_FILE="contracts/deploy-pay.env"
[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE. Copy contracts/deploy-pay.env.example and fill it in." >&2; exit 1; }
set -a; . "$ENV_FILE"; set +a

[ -n "${VAULTFLOWPAY_USDC:-}" ] || { echo "VAULTFLOWPAY_USDC is empty in $ENV_FILE" >&2; exit 1; }
[[ "$VAULTFLOWPAY_USDC" =~ ^0x[0-9a-fA-F]{40}$ ]] || { echo "VAULTFLOWPAY_USDC is not a valid address" >&2; exit 1; }

if [ "${VAULTFLOWPAY_SIGNER:-keystore}" = "ledger" ]; then
  SIGNER=(--ledger)
else
  [ -n "${VAULTFLOWPAY_KEYSTORE_ACCOUNT:-}" ] || { echo "Set VAULTFLOWPAY_KEYSTORE_ACCOUNT (a name from 'cast wallet import') or VAULTFLOWPAY_SIGNER=ledger" >&2; exit 1; }
  SIGNER=(--account "$VAULTFLOWPAY_KEYSTORE_ACCOUNT")
fi

echo "Compiling ..."
forge build >/dev/null

echo "Checking the RPC reports chain $CHAIN_ID ..."
ACTUAL="$(cast chain-id --rpc-url "$RPC")"
[ "$ACTUAL" = "$CHAIN_ID" ] || { echo "RPC reports chain $ACTUAL, expected $CHAIN_ID. Aborting." >&2; exit 1; }
CODE="$(cast code "$VAULTFLOWPAY_USDC" --rpc-url "$RPC")"
[ "$CODE" != "0x" ] || { echo "No contract exists at VAULTFLOWPAY_USDC on this network. Aborting." >&2; exit 1; }
DECIMALS="$(cast call "$VAULTFLOWPAY_USDC" 'decimals()(uint8)' --rpc-url "$RPC")"
[ "$DECIMALS" = "6" ] || { echo "USDC token reports $DECIMALS decimals, expected 6. Aborting." >&2; exit 1; }

cat <<EOF

============== VaultFlowPay deployment summary ==============
Network:      $NETWORK (chain $CHAIN_ID)   RPC: $RPC
USDC token:   $VAULTFLOWPAY_USDC   (decimals: $DECIMALS; VaultFlowPay gets its OWN new address)
Owner/admin:  none. The contract has no owner and nothing can be changed after deployment.
Signer:       ${SIGNER[*]}
=============================================================

EOF

echo "Step 1/3: dry run (simulates against the live network, sends nothing)"
forge script contracts/script/DeployVaultFlowPay.s.sol:DeployVaultFlowPay --rpc-url "$RPC" "${SIGNER[@]}"

echo
echo "Step 2/3: broadcast. This sends a REAL transaction and spends USDC for gas. It cannot be undone."
read -r -p "Type exactly '$CONFIRM' to continue, anything else aborts: " ANSWER
[ "$ANSWER" = "$CONFIRM" ] || { echo "Aborted. Nothing was sent."; exit 0; }

forge script contracts/script/DeployVaultFlowPay.s.sol:DeployVaultFlowPay --rpc-url "$RPC" "${SIGNER[@]}" --broadcast

RUN="broadcast/DeployVaultFlowPay.s.sol/$CHAIN_ID/run-latest.json"
TX_HASH="$(python3 -c "import json;t=json.load(open('$RUN'))['transactions'];print(t[0]['hash'])")"
echo
echo "Deployment transaction: $TX_HASH"
echo
echo "Step 3/3: verify the deployed contract from the chain receipt, then submit source verification."
bun run scripts/verify-pay-deployment.ts --tx "$TX_HASH" --chain "$CHAIN_ID" --usdc "$VAULTFLOWPAY_USDC"
ADDRESS="$(cast receipt "$TX_HASH" contractAddress --rpc-url "$RPC")"
forge verify-contract "$ADDRESS" contracts/VaultFlowPay.sol:VaultFlowPay --chain-id "$CHAIN_ID" \
  --verifier blockscout --verifier-url "$EXPLORER_API" \
  --constructor-args "$(cast abi-encode 'constructor(address)' "$VAULTFLOWPAY_USDC")" || \
  echo "Source verification did not complete. Retry the forge verify-contract command later or verify in the explorer UI."
