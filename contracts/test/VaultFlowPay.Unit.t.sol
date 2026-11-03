// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {VaultFlowPay} from "../VaultFlowPay.sol";
import {VaultFlowPayTestBase} from "./VaultFlowPay.Base.t.sol";
import {PayToken, PayForceSender} from "./VaultFlowPay.Mocks.t.sol";

contract VaultFlowPayUnitTest is VaultFlowPayTestBase {
    // ---------------------------------------------------------------- constructor

    function test_Constructor_StoresToken() public view {
        assertEq(address(payC.usdc()), address(usdc));
    }

    function test_Constructor_RevertsOnZeroAddress() public {
        vm.expectRevert(VaultFlowPay.ZeroAddress.selector);
        new VaultFlowPay(address(0));
    }

    function test_Constructor_RevertsOnNoCode_EOA() public {
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.TokenHasNoCode.selector, alice));
        new VaultFlowPay(alice);
    }

    function test_Constructor_RevertsOn18Decimals() public {
        PayToken t18 = new PayToken(18);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvalidDecimals.selector, uint8(18)));
        new VaultFlowPay(address(t18));
    }

    function test_Constructor_RevertsOnZeroDecimals() public {
        PayToken t0 = new PayToken(0);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvalidDecimals.selector, uint8(0)));
        new VaultFlowPay(address(t0));
    }

    function test_Constructor_RevertsWhenDecimalsCallFails() public {
        // A contract with code but no decimals() function.
        vm.expectRevert();
        new VaultFlowPay(address(this));
    }

    // ---------------------------------------------------------------- happy path

    function test_Pay_MovesFundsDirectlyAndHoldsNothing() public {
        uint256 amount = 123e6;
        assertEq(usdc.balanceOf(address(payC)), 0);

        _pay(alice, carol, amount, INV, "rent");

        assertEq(usdc.balanceOf(alice), START - amount);
        assertEq(usdc.balanceOf(carol), amount);
        assertEq(usdc.balanceOf(address(payC)), 0);
        assertEq(usdc.totalSupply(), 3 * START);
    }

    function test_Pay_EmitsPaymentMade() public {
        vm.expectEmit(true, true, true, true, address(payC));
        emit VaultFlowPay.PaymentMade(alice, carol, 50e6, INV, "hello");
        _pay(alice, carol, 50e6, INV, "hello");
    }

    function test_Pay_EmitsPaymentMade_ZeroInvoiceEmptyMemo() public {
        vm.expectEmit(true, true, true, true, address(payC));
        emit VaultFlowPay.PaymentMade(alice, carol, 1, bytes32(0), "");
        _pay(alice, carol, 1, bytes32(0), "");
    }

    function test_Pay_RecordsReceipt() public {
        vm.warp(1_700_000_000);
        assertFalse(payC.isPaid(alice, carol, INV));

        _pay(alice, carol, 77e6, INV, "");

        assertTrue(payC.isPaid(alice, carol, INV));
        VaultFlowPay.Payment memory p = payC.getPayment(alice, carol, INV);
        assertEq(p.payer, alice);
        assertEq(uint256(p.paidAt), 1_700_000_000);
        assertEq(uint256(p.amount), 77e6);
    }

    function test_GetPayment_UnpaidIsAllZero() public view {
        VaultFlowPay.Payment memory p = payC.getPayment(alice, carol, INV);
        assertEq(p.payer, address(0));
        assertEq(uint256(p.paidAt), 0);
        assertEq(uint256(p.amount), 0);
        assertFalse(payC.isPaid(alice, carol, INV));
    }

    function test_ReceiptKeyedByPayerPayeeInvoice_OtherKeysUnpaid() public {
        _pay(alice, carol, 5e6, INV, "");
        assertFalse(payC.isPaid(alice, carol, INV2));
        assertFalse(payC.isPaid(alice, bob, INV));
        assertFalse(payC.isPaid(bob, carol, INV));
        assertFalse(payC.isPaid(carol, alice, INV));
    }

    function test_ZeroInvoice_IsEventOnlyAndRepeatable() public {
        _pay(alice, carol, 1e6, bytes32(0), "a");
        _pay(alice, carol, 2e6, bytes32(0), "b");
        assertEq(usdc.balanceOf(carol), 3e6);
        assertFalse(payC.isPaid(alice, carol, bytes32(0)));
        VaultFlowPay.Payment memory p = payC.getPayment(alice, carol, bytes32(0));
        assertEq(uint256(p.paidAt), 0);
        assertEq(p.payer, address(0));
    }

    function test_Pay_MaxUint96Amount() public {
        usdc.mint(alice, MAX_U96);
        _pay(alice, carol, MAX_U96, INV, "");
        assertEq(usdc.balanceOf(carol), MAX_U96);
        assertEq(uint256(payC.getPayment(alice, carol, INV).amount), MAX_U96);
    }

    function test_Pay_OneBaseUnit() public {
        _pay(alice, carol, 1, INV, "");
        assertEq(usdc.balanceOf(carol), 1);
    }

    // ---------------------------------------------------------------- invoice semantics

    function test_SamePayerSameInvoiceSamePayee_Reverts() public {
        _pay(alice, carol, 1e6, INV, "");
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvoiceAlreadyPaid.selector, alice, carol, INV));
        payC.pay(carol, 1e6, INV, "");
        // different amount/memo does not matter
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlowPay.InvoiceAlreadyPaid.selector, alice, carol, INV));
        payC.pay(carol, 9e6, INV, "other");
    }

    function test_DifferentPayerSameInvoiceSucceeds() public {
        vm.warp(100);
        _pay(alice, carol, 1e6, INV, "");
        vm.warp(200);
        _pay(bob, carol, 2e6, INV, "");

        VaultFlowPay.Payment memory pa = payC.getPayment(alice, carol, INV);
        VaultFlowPay.Payment memory pb = payC.getPayment(bob, carol, INV);
        assertEq(pa.payer, alice);
        assertEq(uint256(pa.amount), 1e6);
        assertEq(uint256(pa.paidAt), 100);
        assertEq(pb.payer, bob);
        assertEq(uint256(pb.amount), 2e6);
        assertEq(uint256(pb.paidAt), 200);
    }

    function test_OutsiderCannotConsumeAnotherPayersInvoice() public {
        // mallory pays carol with the same invoice id first
        _pay(mallory, carol, 1, INV, "squat");
        assertFalse(payC.isPaid(alice, carol, INV));

        // alice can still pay her own invoice, and her receipt is hers
        _pay(alice, carol, 10e6, INV, "");
        assertTrue(payC.isPaid(alice, carol, INV));
        assertEq(payC.getPayment(alice, carol, INV).payer, alice);
        assertEq(uint256(payC.getPayment(alice, carol, INV).amount), 10e6);
        // mallory's receipt untouched
        assertEq(uint256(payC.getPayment(mallory, carol, INV).amount), 1);
    }

    function test_SamePayerSameInvoiceDifferentPayeeSucceeds() public {
        _pay(alice, carol, 1e6, INV, "");
        _pay(alice, bob, 2e6, INV, "");
        assertTrue(payC.isPaid(alice, carol, INV));
        assertTrue(payC.isPaid(alice, bob, INV));
        assertEq(uint256(payC.getPayment(alice, bob, INV).amount), 2e6);
    }

    function test_SamePayerDifferentInvoiceSucceeds() public {
        _pay(alice, carol, 1e6, INV, "");
        _pay(alice, carol, 1e6, INV2, "");
        assertTrue(payC.isPaid(alice, carol, INV2));
    }

    // ---------------------------------------------------------------- native / forced funds

    function test_NativeEthSendRejected() public {
        vm.deal(alice, 1 ether);
        vm.prank(alice);
        (bool ok,) = address(payC).call{value: 1 ether}("");
        assertFalse(ok);
        assertEq(address(payC).balance, 0);
    }

    function test_NativeEthWithPayCallRejected() public {
        vm.deal(alice, 1 ether);
        vm.prank(alice);
        (bool ok,) = address(payC).call{value: 1}(
            abi.encodeCall(VaultFlowPay.pay, (carol, 1e6, INV, ""))
        );
        assertFalse(ok);
        assertFalse(payC.isPaid(alice, carol, INV));
        assertEq(usdc.balanceOf(carol), 0);
    }

    function test_UnknownSelectorRejected() public {
        (bool ok,) = address(payC).call(abi.encodeWithSignature("rescue(address)", alice));
        assertFalse(ok);
    }

    function test_ForcedTokensDoNotAffectPay() public {
        usdc.mint(address(payC), 500e6);
        // direct transfer of tokens from a user
        vm.prank(bob);
        usdc.transfer(address(payC), 7e6);
        uint256 stuck = usdc.balanceOf(address(payC));
        assertEq(stuck, 507e6);

        _pay(alice, carol, 40e6, INV, "m");

        assertEq(usdc.balanceOf(carol), 40e6);
        assertEq(usdc.balanceOf(address(payC)), stuck); // untouched, neither grows nor shrinks
        assertTrue(payC.isPaid(alice, carol, INV));
    }

    function test_ForcedEthDoesNotAffectPay() public {
        vm.deal(address(this), 1 ether);
        new PayForceSender{value: 1 ether}(payable(address(payC)));
        assertEq(address(payC).balance, 1 ether);

        _pay(alice, carol, 3e6, INV, "");
        assertEq(usdc.balanceOf(carol), 3e6);
        assertEq(address(payC).balance, 1 ether);
    }
}
