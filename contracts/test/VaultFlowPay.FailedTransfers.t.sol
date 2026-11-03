// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {VaultFlowPay} from "../VaultFlowPay.sol";
import {VaultFlowPayTestBase} from "./VaultFlowPay.Base.t.sol";
import {
    PayToken,
    PayFeeToken,
    PayOddToken,
    PayBlocklistToken,
    PayFalseToken,
    PayReentrantToken,
    PayHookToken,
    PayReentrantRecipient
} from "./VaultFlowPay.Mocks.t.sol";

contract VaultFlowPayFailedTransfersTest is VaultFlowPayTestBase {
    /// @dev Rebind `payC`/`usdc` to a fresh deployment on `token`; fund and approve alice.
    function _useToken(PayToken token) internal {
        usdc = token;
        payC = new VaultFlowPay(address(token));
        _fund(token, alice);
    }

    // ---------------------------------------------------------------- fee-on-transfer

    function test_FeeOnTransfer_Reverts() public {
        _useToken(new PayFeeToken());
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.UnexpectedReceivedAmount.selector, 100e6, 100e6 - 1));
        payC.pay(carol, 100e6, INV, "");
        assertFalse(payC.isPaid(alice, carol, INV));
        assertEq(usdc.balanceOf(alice), START);
        assertEq(usdc.balanceOf(carol), 0);
        assertEq(usdc.balanceOf(address(payC)), 0);
    }

    function test_FeeOnTransfer_ZeroInvoiceAlsoReverts() public {
        _useToken(new PayFeeToken());
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.UnexpectedReceivedAmount.selector, 1, 0));
        payC.pay(carol, 1, bytes32(0), "");
    }

    function test_OverCreditingToken_Reverts() public {
        _useToken(new PayOddToken(1));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.UnexpectedReceivedAmount.selector, 10e6, 10e6 + 1));
        payC.pay(carol, 10e6, INV, "");
        assertFalse(payC.isPaid(alice, carol, INV));
    }

    function test_RecipientBalanceDecrease_ReportsZeroReceived() public {
        _useToken(new PayOddToken(2));
        usdc.mint(carol, 10);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.UnexpectedReceivedAmount.selector, 5e6, 0));
        payC.pay(carol, 5e6, INV, "");
        assertFalse(payC.isPaid(alice, carol, INV));
    }

    // ---------------------------------------------------------------- blocklist

    function test_BlockedRecipient_RevertsAndRollsBackReceipt_ThenRetrySucceeds() public {
        PayBlocklistToken t = new PayBlocklistToken();
        _useToken(t);
        t.setBlocked(carol, true);

        vm.prank(alice);
        vm.expectRevert(bytes("Blocklistable: recipient is blocklisted"));
        payC.pay(carol, 10e6, INV, "m");

        assertFalse(payC.isPaid(alice, carol, INV));
        assertEq(payC.getPayment(alice, carol, INV).payer, address(0));
        assertEq(t.balanceOf(alice), START);

        t.setBlocked(carol, false);
        _pay(alice, carol, 10e6, INV, "m");
        assertTrue(payC.isPaid(alice, carol, INV));
        assertEq(t.balanceOf(carol), 10e6);
    }

    function test_BlockedSender_RevertsAndRollsBackReceipt_ThenRetrySucceeds() public {
        PayBlocklistToken t = new PayBlocklistToken();
        _useToken(t);
        t.setBlocked(alice, true);

        vm.prank(alice);
        vm.expectRevert(bytes("Blocklistable: sender is blocklisted"));
        payC.pay(carol, 10e6, INV, "");
        assertFalse(payC.isPaid(alice, carol, INV));

        t.setBlocked(alice, false);
        _pay(alice, carol, 10e6, INV, "");
        assertTrue(payC.isPaid(alice, carol, INV));
    }

    function test_BlockedPayContract_Reverts() public {
        PayBlocklistToken t = new PayBlocklistToken();
        _useToken(t);
        t.setBlocked(address(payC), true);
        vm.prank(alice);
        vm.expectRevert(bytes("Blocklistable: spender is blocklisted"));
        payC.pay(carol, 10e6, INV, "");
        assertFalse(payC.isPaid(alice, carol, INV));
    }

    function test_BlockedRecipient_DoesNotAffectOtherRecipients() public {
        PayBlocklistToken t = new PayBlocklistToken();
        _useToken(t);
        t.setBlocked(carol, true);
        _pay(alice, bob, 1e6, INV, "");
        assertTrue(payC.isPaid(alice, bob, INV));
    }

    // ---------------------------------------------------------------- false return

    function test_TransferFromReturnsFalse_RevertsAndRollsBack_ThenRetrySucceeds() public {
        PayFalseToken t = new PayFalseToken();
        _useToken(t);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(t)));
        payC.pay(carol, 10e6, INV, "");
        assertFalse(payC.isPaid(alice, carol, INV));
        assertEq(t.balanceOf(carol), 0);

        t.setFailing(false);
        _pay(alice, carol, 10e6, INV, "");
        assertTrue(payC.isPaid(alice, carol, INV));
        assertEq(t.balanceOf(carol), 10e6);
    }

    function test_FeeTokenFailure_RollsBackReceipt() public {
        PayFeeToken t = new PayFeeToken();
        _useToken(t);
        vm.prank(alice);
        vm.expectRevert();
        payC.pay(carol, 10e6, INV, "");
        assertFalse(payC.isPaid(alice, carol, INV));
        // invoice is still available to a correct payment on a fresh deployment of the same id
        assertEq(uint256(payC.getPayment(alice, carol, INV).paidAt), 0);
    }

    // ---------------------------------------------------------------- reentrancy

    function test_ReentrantToken_InnerPayBlocked_OuterSucceeds() public {
        PayReentrantToken t = new PayReentrantToken();
        _useToken(t);
        t.arm(address(payC), bob, false);

        _pay(alice, carol, 10e6, INV, "");

        assertTrue(t.attempted());
        assertFalse(t.lastOk());
        assertEq(bytes4(t.lastRevert()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(t.balanceOf(carol), 10e6);
        assertEq(t.balanceOf(bob), 0); // inner payment never happened
        assertTrue(payC.isPaid(alice, carol, INV));
    }

    function test_ReentrantToken_BubbledFailureRevertsOuterAndRollsBack() public {
        PayReentrantToken t = new PayReentrantToken();
        _useToken(t);
        t.arm(address(payC), bob, true);

        vm.prank(alice);
        vm.expectRevert(ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        payC.pay(carol, 10e6, INV, "");

        assertFalse(payC.isPaid(alice, carol, INV));
        assertEq(t.balanceOf(carol), 0);
        assertEq(t.balanceOf(alice), START);
    }

    function test_ReentrantRecipientHook_InnerPayBlocked_OuterSucceeds() public {
        PayHookToken t = new PayHookToken();
        _useToken(t);
        PayReentrantRecipient rcpt = new PayReentrantRecipient(address(payC), bob, false);

        _pay(alice, address(rcpt), 10e6, INV, "");

        assertTrue(rcpt.attempted());
        assertEq(bytes4(rcpt.lastRevert()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(t.balanceOf(address(rcpt)), 10e6);
        assertTrue(payC.isPaid(alice, address(rcpt), INV));
    }

    function test_ReentrantRecipientHook_BubbledFailureRollsBack() public {
        PayHookToken t = new PayHookToken();
        _useToken(t);
        PayReentrantRecipient rcpt = new PayReentrantRecipient(address(payC), bob, true);

        vm.prank(alice);
        vm.expectRevert(ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        payC.pay(address(rcpt), 10e6, INV, "");

        assertFalse(payC.isPaid(alice, address(rcpt), INV));
        assertEq(t.balanceOf(address(rcpt)), 0);
    }

    function test_GuardResets_SecondPayAfterReentryAttemptWorks() public {
        PayReentrantToken t = new PayReentrantToken();
        _useToken(t);
        t.arm(address(payC), bob, false);
        _pay(alice, carol, 1e6, INV, "");
        _pay(alice, carol, 1e6, INV2, "");
        assertTrue(payC.isPaid(alice, carol, INV2));
    }
}
