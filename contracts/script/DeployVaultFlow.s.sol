// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console2} from "forge-std/Script.sol";
import {VaultFlow} from "../VaultFlow.sol";

/**
 * @title DeployVaultFlow
 * @notice Deploys VaultFlow to Arc mainnet (5042) or Arc testnet (5042002).
 * @dev Reads its parameters from the environment so nothing is hardcoded. The signer is never
 * read from an env var: pass a Foundry keystore (`--account`) or hardware wallet (`--ledger`).
 *
 *   VAULTFLOW_OWNER      address that will own the vault (your own wallet, ideally a multisig)
 *   VAULTFLOW_USDC       USDC ERC-20 address on the target chain (see docs.arc.io contract addresses)
 *   VAULTFLOW_TOTAL_CAP  aggregate deposit cap in USDC base units (6 decimals)
 *   VAULTFLOW_USER_CAP   per-account cap in USDC base units (6 decimals)
 */
contract DeployVaultFlow is Script {
    uint256 internal constant ARC_MAINNET = 5042;
    uint256 internal constant ARC_TESTNET = 5042002;

    function run() external returns (VaultFlow vault) {
        require(block.chainid == ARC_MAINNET || block.chainid == ARC_TESTNET, "Unsupported chain: expected Arc");

        address owner = vm.envAddress("VAULTFLOW_OWNER");
        address usdc = vm.envAddress("VAULTFLOW_USDC");
        uint256 totalCap = vm.envUint("VAULTFLOW_TOTAL_CAP");
        uint256 userCap = vm.envUint("VAULTFLOW_USER_CAP");

        require(owner != address(0), "VAULTFLOW_OWNER is zero");
        require(usdc.code.length > 0, "VAULTFLOW_USDC has no code on this chain");
        require(totalCap > 0 && userCap > 0 && userCap <= totalCap, "Invalid caps");

        console2.log("Chain id:      ", block.chainid);
        console2.log("Owner:         ", owner);
        console2.log("USDC:          ", usdc);
        console2.log("Total cap:     ", totalCap);
        console2.log("Per-user cap:  ", userCap);

        vm.startBroadcast();
        vault = new VaultFlow(owner, usdc, totalCap, userCap);
        vm.stopBroadcast();

        require(vault.owner() == owner, "Owner mismatch after deploy");
        require(address(vault.usdc()) == usdc, "USDC mismatch after deploy");
        console2.log("VaultFlow deployed at:", address(vault));
    }
}
