// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {VaultFlowPay} from "../VaultFlowPay.sol";
import {VaultFlowPayTestBase} from "./VaultFlowPay.Base.t.sol";

contract VaultFlowPayFuzzTest is VaultFlowPayTestBase {
    function testFuzz_Pay_AmountMovesExactlyAndHoldsNothing(uint256 amount, bytes32 inv, uint64 ts) public {
        amount = bound(amount, 1, MAX_U96);
        ts = uint64(bound(ts, 1, type(uint64).max));
        usdc.mint(alice, amount);
        uint256 aliceBefore = usdc.balanceOf(alice);
        vm.warp(ts);

        _pay(alice, carol, amount, inv, "");

        assertEq(usdc.balanceOf(alice), aliceBefore - amount);
        assertEq(usdc.balanceOf(carol), amount);
        assertEq(usdc.balanceOf(address(payC)), 0);
        if (inv == bytes32(0)) {
            assertFalse(payC.isPaid(alice, carol, inv));
        } else {
            VaultFlowPay.Payment memory p = payC.getPayment(alice, carol, inv);
            assertTrue(payC.isPaid(alice, carol, inv));
            assertEq(p.payer, alice);
            assertEq(uint256(p.amount), amount);
            assertEq(uint256(p.paidAt), uint256(ts));
        }
    }

    function testFuzz_Pay_AmountAboveUint96Reverts(uint256 amount) public {
        amount = bound(amount, MAX_U96 + 1, type(uint256).max);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvalidAmount.selector, amount, MAX_U96));
        payC.pay(carol, amount, INV, "");
    }

    function testFuzz_Invoice_SecondPaySameKeyReverts(bytes32 inv, uint256 a1, uint256 a2) public {
        vm.assume(inv != bytes32(0));
        a1 = bound(a1, 1, 100e6);
        a2 = bound(a2, 1, 100e6);
        _pay(alice, carol, a1, inv, "");
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvoiceAlreadyPaid.selector, alice, carol, inv));
        payC.pay(carol, a2, inv, "");
        assertEq(uint256(payC.getPayment(alice, carol, inv).amount), a1);
    }

    function testFuzz_Invoice_ZeroInvoiceRepeatable(uint8 times, uint256 amount) public {
        times = uint8(bound(times, 1, 20));
        amount = bound(amount, 1, 1000e6);
        for (uint256 i; i < times; ++i) {
            _pay(alice, carol, amount, bytes32(0), "");
        }
        assertEq(usdc.balanceOf(carol), uint256(times) * amount);
        assertFalse(payC.isPaid(alice, carol, bytes32(0)));
    }

    function testFuzz_Invoice_ScopedByPayerAndPayee(bytes32 inv) public {
        vm.assume(inv != bytes32(0));
        _pay(alice, carol, 1e6, inv, "");
        assertTrue(payC.isPaid(alice, carol, inv));
        assertFalse(payC.isPaid(bob, carol, inv));
        assertFalse(payC.isPaid(mallory, carol, inv));
        assertFalse(payC.isPaid(alice, bob, inv));
        // others can still pay the same id
        _pay(bob, carol, 1e6, inv, "");
        _pay(alice, bob, 1e6, inv, "");
        assertTrue(payC.isPaid(bob, carol, inv));
        assertTrue(payC.isPaid(alice, bob, inv));
    }

    function testFuzz_Memo_LengthBoundary(uint256 len) public {
        len = bound(len, 0, 1000);
        vm.prank(alice);
        if (len > 140) {
            vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.MemoTooLong.selector, len));
            payC.pay(carol, 1e6, INV, _memo(len));
            assertFalse(payC.isPaid(alice, carol, INV));
            assertEq(usdc.balanceOf(carol), 0);
        } else {
            vm.expectEmit(true, true, true, true, address(payC));
            emit VaultFlowPay.PaymentMade(alice, carol, 1e6, INV, _memo(len));
            payC.pay(carol, 1e6, INV, _memo(len));
            assertTrue(payC.isPaid(alice, carol, INV));
            assertEq(usdc.balanceOf(carol), 1e6);
        }
    }

    function testFuzz_Recipient_Validation(address to) public {
        vm.assume(to != address(usdc));
        vm.prank(alice);
        if (to == address(0)) {
            vm.expectRevert(VaultFlowPay.ZeroAddress.selector);
        } else if (to == address(payC) || to == alice) {
            vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvalidRecipient.selector, to));
        }
        payC.pay(to, 1e6, INV, "");
        if (to != address(0) && to != address(payC) && to != alice) {
            assertEq(usdc.balanceOf(to), 1e6);
        }
    }
}
