// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {VaultFlowPay} from "../VaultFlowPay.sol";
import {PayToken} from "./VaultFlowPay.Mocks.t.sol";

abstract contract VaultFlowPayTestBase is Test {
    VaultFlowPay internal payC;
    PayToken internal usdc;

    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal mallory = makeAddr("mallory");

    bytes32 internal constant INV = keccak256("invoice-1");
    bytes32 internal constant INV2 = keccak256("invoice-2");
    uint256 internal constant START = 1_000_000e6;
    uint256 internal constant MAX_U96 = type(uint96).max;

    function setUp() public virtual {
        usdc = new PayToken(6);
        payC = new VaultFlowPay(address(usdc));
        _fund(usdc, alice);
        _fund(usdc, bob);
        _fund(usdc, mallory);
    }

    /// @dev Mint START and approve the pay contract for max.
    function _fund(PayToken token, address who) internal {
        token.mint(who, START);
        vm.prank(who);
        token.approve(address(payC), type(uint256).max);
    }

    function _pay(address from, address to, uint256 amount, bytes32 inv, string memory memo) internal {
        vm.prank(from);
        payC.pay(to, amount, inv, memo);
    }

    function _memo(uint256 len) internal pure returns (string memory) {
        return string(new bytes(len)); // `len` zero bytes; valid as calldata string for length checks
    }
}
