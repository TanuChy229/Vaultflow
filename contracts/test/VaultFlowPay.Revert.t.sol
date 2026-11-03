// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {VaultFlowPay} from "../VaultFlowPay.sol";
import {VaultFlowPayTestBase} from "./VaultFlowPay.Base.t.sol";
import {PayToken} from "./VaultFlowPay.Mocks.t.sol";

contract VaultFlowPayRevertTest is VaultFlowPayTestBase {
    function _expectInvalidAmount(uint256 amount) internal {
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvalidAmount.selector, amount, MAX_U96));
    }

    // ---------------------------------------------------------------- argument validation

    function test_Revert_ZeroRecipient() public {
        vm.prank(alice);
        vm.expectRevert(VaultFlowPay.ZeroAddress.selector);
        payC.pay(address(0), 1e6, INV, "");
    }

    function test_Revert_RecipientIsContract() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvalidRecipient.selector, address(payC)));
        payC.pay(address(payC), 1e6, INV, "");
    }

    function test_Revert_RecipientIsSelf() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvalidRecipient.selector, alice));
        payC.pay(alice, 1e6, INV, "");
    }

    function test_Revert_ZeroAmount() public {
        _expectInvalidAmount(0);
        vm.prank(alice);
        payC.pay(carol, 0, INV, "");
    }

    function test_Revert_AmountAboveUint96() public {
        _expectInvalidAmount(MAX_U96 + 1);
        vm.prank(alice);
        payC.pay(carol, MAX_U96 + 1, INV, "");
    }

    function test_Revert_AmountMaxUint256() public {
        _expectInvalidAmount(type(uint256).max);
        vm.prank(alice);
        payC.pay(carol, type(uint256).max, INV, "");
    }

    function test_Revert_InvalidAmountTakesPrecedenceOverMemo() public {
        _expectInvalidAmount(0);
        vm.prank(alice);
        payC.pay(carol, 0, INV, _memo(500));
    }

    function test_Revert_InvalidRecipientTakesPrecedenceOverAmount() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvalidRecipient.selector, alice));
        payC.pay(alice, 0, INV, "");
    }

    function test_Revert_ZeroAddressTakesPrecedenceOverAmount() public {
        vm.prank(alice);
        vm.expectRevert(VaultFlowPay.ZeroAddress.selector);
        payC.pay(address(0), 0, INV, "");
    }

    // ---------------------------------------------------------------- memo boundaries

    function test_Memo_140BytesOk() public {
        _pay(alice, carol, 1e6, INV, _memo(140));
        assertTrue(payC.isPaid(alice, carol, INV));
    }

    function test_Memo_140BytesEmitsFullMemo() public {
        string memory memo = _memo(140);
        vm.expectEmit(true, true, true, true, address(payC));
        emit VaultFlowPay.PaymentMade(alice, carol, 1e6, INV, memo);
        _pay(alice, carol, 1e6, INV, memo);
    }

    function test_Memo_141BytesReverts() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.MemoTooLong.selector, uint256(141)));
        payC.pay(carol, 1e6, INV, _memo(141));
        assertFalse(payC.isPaid(alice, carol, INV));
        assertEq(usdc.balanceOf(carol), 0);
    }

    function test_Memo_EmptyOk() public {
        _pay(alice, carol, 1e6, INV, "");
        assertEq(usdc.balanceOf(carol), 1e6);
    }

    function test_Memo_MultibyteCountsBytesNotChars() public {
        // "€" is 3 bytes. 46 * 3 + 2 = 140 bytes (48 chars) -> ok.
        string memory ok = string.concat(_repeat(unicode"€", 46), "ab");
        assertEq(bytes(ok).length, 140);
        _pay(alice, carol, 1e6, INV, ok);

        // 47 * 3 = 141 bytes (47 chars) -> revert.
        string memory bad = _repeat(unicode"€", 47);
        assertEq(bytes(bad).length, 141);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.MemoTooLong.selector, uint256(141)));
        payC.pay(carol, 1e6, INV2, bad);
    }

    function _repeat(string memory s, uint256 n) internal pure returns (string memory out) {
        for (uint256 i; i < n; ++i) out = string.concat(out, s);
    }

    // ---------------------------------------------------------------- allowance / balance

    function test_Revert_NoAllowance() public {
        vm.prank(alice);
        usdc.approve(address(payC), 0);
        vm.prank(alice);
        vm.expectRevert(bytes("PayToken: allowance"));
        payC.pay(carol, 1e6, INV, "");
        assertFalse(payC.isPaid(alice, carol, INV));
    }

    function test_Revert_InsufficientAllowance() public {
        vm.prank(alice);
        usdc.approve(address(payC), 1e6 - 1);
        vm.prank(alice);
        vm.expectRevert(bytes("PayToken: allowance"));
        payC.pay(carol, 1e6, INV, "");
    }

    function test_Revert_InsufficientBalance() public {
        vm.prank(alice);
        vm.expectRevert(bytes("PayToken: balance"));
        payC.pay(carol, START + 1, INV, "");
        assertFalse(payC.isPaid(alice, carol, INV));
        assertEq(usdc.balanceOf(alice), START);
    }

    function test_Revert_PayerWithNoFundsNoApproval() public {
        vm.prank(carol);
        vm.expectRevert(bytes("PayToken: allowance"));
        payC.pay(bob, 1e6, INV, "");
    }

    function test_Retry_AfterAllowanceFix() public {
        vm.prank(alice);
        usdc.approve(address(payC), 0);
        vm.prank(alice);
        vm.expectRevert(bytes("PayToken: allowance"));
        payC.pay(carol, 1e6, INV, "");

        vm.prank(alice);
        usdc.approve(address(payC), 1e6);
        _pay(alice, carol, 1e6, INV, "");
        assertTrue(payC.isPaid(alice, carol, INV));
        assertEq(usdc.allowance(alice, address(payC)), 0);
    }

    // ---------------------------------------------------------------- invoice-only guard ordering

    function test_Revert_ReplayAfterSuccessDoesNotMoveFunds() public {
        _pay(alice, carol, 1e6, INV, "");
        uint256 aliceBal = usdc.balanceOf(alice);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvoiceAlreadyPaid.selector, alice, carol, INV));
        payC.pay(carol, 1e6, INV, "");
        assertEq(usdc.balanceOf(alice), aliceBal);
        assertEq(usdc.balanceOf(carol), 1e6);
    }
}
