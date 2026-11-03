// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {VaultFlowPay} from "../VaultFlowPay.sol";

/**
 * @title DeployVaultFlowPay
 * @notice Deploys VaultFlowPay to Arc mainnet (5042) or Arc testnet (5042002).
 * @dev VaultFlowPay has no owner and no admin, so the only parameter is the USDC token address.
 * The signer is never read from an env var: pass a Foundry keystore (`--account`) or a hardware
 * wallet (`--ledger`).
 *
 *   VAULTFLOWPAY_USDC  USDC ERC-20 address on the target chain (see docs.arc.io contract addresses)
 */
contract DeployVaultFlowPay is Script {
    uint256 internal constant ARC_MAINNET = 5042;
    uint256 internal constant ARC_TESTNET = 5042002;

    function run() external returns (VaultFlowPay pay) {
        require(block.chainid == ARC_MAINNET || block.chainid == ARC_TESTNET, "Unsupported chain: expected Arc");

        address usdc = vm.envAddress("VAULTFLOWPAY_USDC");
        require(usdc != address(0), "VAULTFLOWPAY_USDC is zero");
        require(usdc.code.length > 0, "VAULTFLOWPAY_USDC has no code on this chain");
        require(IERC20Metadata(usdc).decimals() == 6, "USDC token must report 6 decimals");

        console2.log("Chain id:", block.chainid);
        console2.log("USDC:    ", usdc);

        vm.startBroadcast();
        pay = new VaultFlowPay(usdc);
        vm.stopBroadcast();

        require(address(pay.usdc()) == usdc, "USDC mismatch after deploy");
        console2.log("VaultFlowPay deployed at:", address(pay));
    }
}
