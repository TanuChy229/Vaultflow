#!/usr/bin/env bash
# Guided VaultFlow deployment. Run this on YOUR machine, never in a shared environment.
#
#   bash scripts/deploy-vaultflow.sh mainnet     # dry run first, then asks you to type a confirmation to broadcast
#   bash scripts/deploy-vaultflow.sh testnet
#
# Nothing is sent until you type the confirmation phrase. The signing key stays in your Foundry keystore
# (password prompt) or on your hardware wallet (confirm on the device). It is never read from an env var.
#
# Configuration: copy contracts/deploy.env.example to contracts/deploy.env and fill it in.
set -euo pipefail

NETWORK="${1:-}"
case "$NETWORK" in
  mainnet) CHAIN_ID=5042;    RPC="https://rpc.mainnet.arc.io";  EXPLORER_API="https://explorer.arc.io/api/";         CONFIRM="DEPLOY TO MAINNET" ;;
  testnet) CHAIN_ID=5042002; RPC="https://rpc.testnet.arc.io";  EXPLORER_API="https://explorer.testnet.arc.io/api/"; CONFIRM="DEPLOY TO TESTNET" ;;
  *) echo "Usage: bash scripts/deploy-vaultflow.sh mainnet|testnet" >&2; exit 1 ;;
esac

ENV_FILE="contracts/deploy.env"
[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE. Copy contracts/deploy.env.example and fill it in." >&2; exit 1; }
set -a; . "$ENV_FILE"; set +a

for var in VAULTFLOW_OWNER VAULTFLOW_USDC VAULTFLOW_TOTAL_CAP VAULTFLOW_USER_CAP; do
  [ -n "${!var:-}" ] || { echo "$var is empty in $ENV_FILE" >&2; exit 1; }
done
[[ "$VAULTFLOW_OWNER" =~ ^0x[0-9a-fA-F]{40}$ ]] || { echo "VAULTFLOW_OWNER is not a valid address" >&2; exit 1; }
[[ "$VAULTFLOW_USDC"  =~ ^0x[0-9a-fA-F]{40}$ ]] || { echo "VAULTFLOW_USDC is not a valid address" >&2; exit 1; }
[ "$VAULTFLOW_OWNER" != "0x0000000000000000000000000000000000000000" ] || { echo "Owner cannot be the zero address" >&2; exit 1; }

if [ "${VAULTFLOW_SIGNER:-keystore}" = "ledger" ]; then
  SIGNER=(--ledger)
else
  [ -n "${VAULTFLOW_KEYSTORE_ACCOUNT:-}" ] || { echo "Set VAULTFLOW_KEYSTORE_ACCOUNT (a name from 'cast wallet import') or VAULTFLOW_SIGNER=ledger" >&2; exit 1; }
  SIGNER=(--account "$VAULTFLOW_KEYSTORE_ACCOUNT")
fi

echo "Checking the RPC reports chain $CHAIN_ID ..."
ACTUAL="$(cast chain-id --rpc-url "$RPC")"
[ "$ACTUAL" = "$CHAIN_ID" ] || { echo "RPC reports chain $ACTUAL, expected $CHAIN_ID. Aborting." >&2; exit 1; }
CODE="$(cast code "$VAULTFLOW_USDC" --rpc-url "$RPC")"
[ "$CODE" != "0x" ] || { echo "No contract exists at VAULTFLOW_USDC on this network. Aborting." >&2; exit 1; }

cat <<EOF

================ VaultFlow deployment summary ================
Network:        $NETWORK (chain $CHAIN_ID)   RPC: $RPC
Owner:          $VAULTFLOW_OWNER
USDC token:     $VAULTFLOW_USDC   (the VaultFlow contract gets its OWN new address)
Total cap:      $VAULTFLOW_TOTAL_CAP base units (6 decimals)
Per-user cap:   $VAULTFLOW_USER_CAP base units (6 decimals)
Signer:         ${SIGNER[*]}
===============================================================

EOF

echo "Step 1/3: dry run (simulates against the live network, sends nothing)"
forge script contracts/script/DeployVaultFlow.s.sol:DeployVaultFlow --rpc-url "$RPC" "${SIGNER[@]}"

echo
echo "Step 2/3: broadcast. This sends a REAL transaction and spends USDC for gas. It cannot be undone."
read -r -p "Type exactly '$CONFIRM' to continue, anything else aborts: " ANSWER
[ "$ANSWER" = "$CONFIRM" ] || { echo "Aborted. Nothing was sent."; exit 0; }

forge script contracts/script/DeployVaultFlow.s.sol:DeployVaultFlow --rpc-url "$RPC" "${SIGNER[@]}" --broadcast

RUN="broadcast/DeployVaultFlow.s.sol/$CHAIN_ID/run-latest.json"
TX_HASH="$(python3 -c "import json;t=json.load(open('$RUN'))['transactions'];print(t[0]['hash'])")"
echo
echo "Deployment transaction: $TX_HASH"
echo
echo "Step 3/3: verify the deployed contract from the chain receipt, then submit source verification."
bun run scripts/verify-deployment.ts --tx "$TX_HASH" --chain "$CHAIN_ID"
ADDRESS="$(cast receipt "$TX_HASH" contractAddress --rpc-url "$RPC")"
forge verify-contract "$ADDRESS" contracts/VaultFlow.sol:VaultFlow --chain-id "$CHAIN_ID" \
  --verifier blockscout --verifier-url "$EXPLORER_API" \
  --constructor-args "$(cast abi-encode 'constructor(address,address,uint256,uint256)' "$VAULTFLOW_OWNER" "$VAULTFLOW_USDC" "$VAULTFLOW_TOTAL_CAP" "$VAULTFLOW_USER_CAP")" || \
  echo "Source verification did not complete. Retry the forge verify-contract command later or verify in the explorer UI."

echo
echo "To connect the app, run:  bun run scripts/verify-deployment.ts --tx $TX_HASH --chain $CHAIN_ID --write-env"
