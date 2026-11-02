// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {VaultFlow} from "../VaultFlow.sol";
import {
    VaultFlowTestBase,
    MockERC20,
    FeeOnTransferToken,
    DrainingToken
} from "./VaultFlow.Base.t.sol";

contract VaultFlowUnitTest is VaultFlowTestBase {
    // ---------------------------------------------------------------- constructor
    function test_Constructor_SetsState() public view {
        assertEq(vault.owner(), owner);
        assertEq(address(vault.usdc()), address(usdc));
        assertEq(vault.totalCap(), TOTAL_CAP);
        assertEq(vault.userCap(), USER_CAP);
        assertEq(vault.totalDeposits(), 0);
        assertEq(vault.minAmount(), 1);
        assertFalse(vault.paused());
    }

    function test_Constructor_RevertsOnZeroOwner() public {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableInvalidOwner.selector, address(0)));
        new VaultFlow(address(0), address(usdc), TOTAL_CAP, USER_CAP);
    }

    function test_Constructor_RevertsOnZeroToken() public {
        vm.expectRevert(VaultFlow.ZeroAddress.selector);
        new VaultFlow(owner, address(0), TOTAL_CAP, USER_CAP);
    }

    function test_Constructor_RevertsWhenTokenHasNoCode() public {
        address eoa = makeAddr("eoa");
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.TokenHasNoCode.selector, eoa));
        new VaultFlow(owner, eoa, TOTAL_CAP, USER_CAP);
    }

    function test_Constructor_RevertsOnZeroTotalCap() public {
        vm.expectRevert(VaultFlow.ZeroCap.selector);
        new VaultFlow(owner, address(usdc), 0, USER_CAP);
    }

    function test_Constructor_RevertsOnZeroUserCap() public {
        vm.expectRevert(VaultFlow.ZeroCap.selector);
        new VaultFlow(owner, address(usdc), TOTAL_CAP, 0);
    }

    // ---------------------------------------------------------------- deposit
    function test_Deposit_CreditsLedgerAndMovesUsdc() public {
        _deposit(alice, 1_000e6);
        assertEq(vault.balanceOf(alice), 1_000e6);
        assertEq(vault.totalDeposits(), 1_000e6);
        assertEq(vault.totalAssets(), 1_000e6);
        assertEq(usdc.balanceOf(alice), FUNDS - 1_000e6);
    }

    function test_Deposit_EmitsDeposited() public {
        _deposit(alice, 400e6);
        vm.startPrank(alice);
        usdc.approve(address(vault), 600e6);
        vm.expectEmit(true, false, false, true, address(vault));
        emit VaultFlow.Deposited(alice, 600e6, 1_000e6);
        vault.deposit(600e6);
        vm.stopPrank();
    }

    function test_Deposit_MinAmountOfOneUnitWorks() public {
        _deposit(alice, 1);
        assertEq(vault.balanceOf(alice), 1);
    }

    function test_Deposit_UpToUserCapExactlyWorks() public {
        _deposit(alice, USER_CAP);
        assertEq(vault.balanceOf(alice), USER_CAP);
    }

    function test_Deposit_RevertsOnZeroAmount() public {
        vm.prank(alice);
        vm.expectRevert(VaultFlow.InvalidAmount.selector);
        vault.deposit(0);
    }

    function test_Deposit_RevertsWhenUserCapExceeded() public {
        _deposit(alice, USER_CAP);
        vm.startPrank(alice);
        usdc.approve(address(vault), 1);
        vm.expectRevert(VaultFlow.UserCapExceeded.selector);
        vault.deposit(1);
        vm.stopPrank();
    }

    function test_Deposit_RevertsWhenSingleDepositAboveUserCap() public {
        vm.startPrank(alice);
        usdc.approve(address(vault), USER_CAP + 1);
        vm.expectRevert(VaultFlow.UserCapExceeded.selector);
        vault.deposit(USER_CAP + 1);
        vm.stopPrank();
    }

    function test_Deposit_RevertsWhenTotalCapExceeded() public {
        vm.prank(owner);
        vault.setCaps(150e6, 100e6);
        _deposit(alice, 100e6);
        vm.startPrank(bob);
        usdc.approve(address(vault), 51e6);
        vm.expectRevert(VaultFlow.TotalCapExceeded.selector);
        vault.deposit(51e6);
        vm.stopPrank();
    }

    function test_Deposit_FillsTotalCapExactly() public {
        vm.prank(owner);
        vault.setCaps(150e6, 100e6);
        _deposit(alice, 100e6);
        _deposit(bob, 50e6);
        assertEq(vault.totalDeposits(), 150e6);
    }

    function test_Deposit_RevertsWhenSingleDepositAboveTotalCap() public {
        vm.prank(owner);
        vault.setCaps(10e6, 100e6);
        vm.startPrank(alice);
        usdc.approve(address(vault), 11e6);
        vm.expectRevert(VaultFlow.TotalCapExceeded.selector);
        vault.deposit(11e6);
        vm.stopPrank();
    }

    function test_Deposit_RevertsWithoutAllowance() public {
        vm.prank(alice);
        vm.expectRevert();
        vault.deposit(1e6);
        assertEq(vault.totalDeposits(), 0);
    }

    function test_Deposit_RevertsWithInsufficientTokenBalance() public {
        address dave = makeAddr("dave");
        vm.startPrank(dave);
        usdc.approve(address(vault), 1e6);
        vm.expectRevert();
        vault.deposit(1e6);
        vm.stopPrank();
        assertEq(vault.balanceOf(dave), 0);
        assertEq(vault.totalDeposits(), 0);
    }

    function test_Deposit_RejectsFeeOnTransferToken() public {
        FeeOnTransferToken fee = new FeeOnTransferToken();
        VaultFlow v = new VaultFlow(owner, address(fee), TOTAL_CAP, USER_CAP);
        fee.mint(alice, 1_000e6);
        vm.startPrank(alice);
        fee.approve(address(v), 1_000e6);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.UnexpectedReceivedAmount.selector, 1_000e6, 990e6));
        v.deposit(1_000e6);
        vm.stopPrank();
        // atomic rollback
        assertEq(v.balanceOf(alice), 0);
        assertEq(v.totalDeposits(), 0);
        assertEq(fee.balanceOf(alice), 1_000e6);
    }

    function test_Deposit_RejectsTokenWhoseVaultBalanceDecreases() public {
        DrainingToken d = new DrainingToken();
        VaultFlow v = new VaultFlow(owner, address(d), TOTAL_CAP, USER_CAP);
        d.mint(address(v), 10e6); // donation so the drain can underflow-free
        d.mint(alice, 1e6);
        d.setDrain(true);
        vm.startPrank(alice);
        d.approve(address(v), 1e6);
        vm.expectRevert(VaultFlow.TokenBalanceDecreased.selector);
        v.deposit(1e6);
        vm.stopPrank();
        assertEq(v.totalDeposits(), 0);
    }

    // ---------------------------------------------------------------- withdraw / withdrawTo
    function test_Withdraw_DebitsLedgerAndPaysCaller() public {
        _deposit(alice, 1_000e6);
        vm.prank(alice);
        vault.withdraw(400e6);
        assertEq(vault.balanceOf(alice), 600e6);
        assertEq(vault.totalDeposits(), 600e6);
        assertEq(usdc.balanceOf(alice), FUNDS - 600e6);
        assertEq(vault.totalAssets(), 600e6);
    }

    function test_Withdraw_EmitsWithdrawn() public {
        _deposit(alice, 1_000e6);
        vm.expectEmit(true, true, false, true, address(vault));
        emit VaultFlow.Withdrawn(alice, alice, 250e6);
        vm.prank(alice);
        vault.withdraw(250e6);
    }

    function test_Withdraw_FullBalance() public {
        _deposit(alice, 1_000e6);
        vm.prank(alice);
        vault.withdraw(1_000e6);
        assertEq(vault.balanceOf(alice), 0);
        assertEq(vault.totalDeposits(), 0);
        assertEq(usdc.balanceOf(alice), FUNDS);
    }

    function test_Withdraw_RevertsOnZeroAmount() public {
        _deposit(alice, 1e6);
        vm.prank(alice);
        vm.expectRevert(VaultFlow.InvalidAmount.selector);
        vault.withdraw(0);
    }

    function test_Withdraw_RevertsWhenInsufficientBalance() public {
        _deposit(alice, 1e6);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InsufficientBalance.selector, 1e6, 1e6 + 1));
        vault.withdraw(1e6 + 1);
    }

    function test_Withdraw_CannotTakeOthersFunds() public {
        _deposit(alice, 1_000e6);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InsufficientBalance.selector, 0, 1));
        vault.withdraw(1);
    }

    function test_WithdrawTo_PaysOtherRecipient() public {
        _deposit(alice, 1_000e6);
        address dest = makeAddr("dest");
        vm.expectEmit(true, true, false, true, address(vault));
        emit VaultFlow.Withdrawn(alice, dest, 300e6);
        vm.prank(alice);
        vault.withdrawTo(dest, 300e6);
        assertEq(usdc.balanceOf(dest), 300e6);
        assertEq(vault.balanceOf(alice), 700e6);
        assertEq(vault.totalDeposits(), 700e6);
    }

    function test_WithdrawTo_RevertsOnZeroRecipient() public {
        _deposit(alice, 1e6);
        vm.prank(alice);
        vm.expectRevert(VaultFlow.ZeroAddress.selector);
        vault.withdrawTo(address(0), 1);
    }

    function test_WithdrawTo_RevertsWhenRecipientIsVault() public {
        _deposit(alice, 1e6);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InvalidRecipient.selector, address(vault)));
        vault.withdrawTo(address(vault), 1);
    }

    function test_WithdrawTo_RevertsOnZeroAmount() public {
        _deposit(alice, 1e6);
        vm.prank(alice);
        vm.expectRevert(VaultFlow.InvalidAmount.selector);
        vault.withdrawTo(bob, 0);
    }

    function test_WithdrawTo_RevertsWhenInsufficientBalance() public {
        _deposit(alice, 1e6);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InsufficientBalance.selector, 1e6, 2e6));
        vault.withdrawTo(bob, 2e6);
    }

    // ---------------------------------------------------------------- transferInVault
    function test_Transfer_MovesLedgerWithoutMovingUsdc() public {
        _deposit(alice, 1_000e6);
        vm.prank(alice);
        vault.transferInVault(bob, 300e6, "rent");
        assertEq(vault.balanceOf(alice), 700e6);
        assertEq(vault.balanceOf(bob), 300e6);
        assertEq(vault.totalDeposits(), 1_000e6);
        assertEq(vault.totalAssets(), 1_000e6);
    }

    function test_Transfer_EmitsVaultTransfer() public {
        _deposit(alice, 1_000e6);
        vm.expectEmit(true, true, false, true, address(vault));
        emit VaultFlow.VaultTransfer(alice, bob, 5e6, "hello");
        vm.prank(alice);
        vault.transferInVault(bob, 5e6, "hello");
    }

    function test_Transfer_RecipientCanWithdrawReceivedFunds() public {
        _deposit(alice, 1_000e6);
        vm.prank(alice);
        vault.transferInVault(bob, 300e6, "");
        vm.prank(bob);
        vault.withdraw(300e6);
        assertEq(usdc.balanceOf(bob), FUNDS + 300e6);
    }

    function test_Transfer_MemoOfExactly140BytesWorks() public {
        _deposit(alice, 10e6);
        vm.prank(alice);
        vault.transferInVault(bob, 1e6, _memo(140));
        assertEq(vault.balanceOf(bob), 1e6);
    }

    function test_Transfer_RevertsWhenMemoTooLong() public {
        _deposit(alice, 10e6);
        string memory m = _memo(141);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.MemoTooLong.selector, 141));
        vault.transferInVault(bob, 1e6, m);
    }

    function test_Transfer_RevertsOnZeroRecipient() public {
        _deposit(alice, 10e6);
        vm.prank(alice);
        vm.expectRevert(VaultFlow.ZeroAddress.selector);
        vault.transferInVault(address(0), 1e6, "");
    }

    function test_Transfer_RevertsOnSelfTransfer() public {
        _deposit(alice, 10e6);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InvalidRecipient.selector, alice));
        vault.transferInVault(alice, 1e6, "");
    }

    function test_Transfer_RevertsWhenRecipientIsVault() public {
        _deposit(alice, 10e6);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InvalidRecipient.selector, address(vault)));
        vault.transferInVault(address(vault), 1e6, "");
    }

    function test_Transfer_RevertsOnZeroAmount() public {
        _deposit(alice, 10e6);
        vm.prank(alice);
        vm.expectRevert(VaultFlow.InvalidAmount.selector);
        vault.transferInVault(bob, 0, "");
    }

    function test_Transfer_RevertsWhenInsufficientBalance() public {
        _deposit(alice, 10e6);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InsufficientBalance.selector, 10e6, 10e6 + 1));
        vault.transferInVault(bob, 10e6 + 1, "");
    }

    function test_Transfer_RevertsWhenRecipientUserCapExceeded() public {
        _deposit(alice, USER_CAP);
        _deposit(bob, USER_CAP);
        vm.prank(alice);
        vm.expectRevert(VaultFlow.UserCapExceeded.selector);
        vault.transferInVault(bob, 1, "");
    }

    function test_Transfer_UpToRecipientCapExactlyWorks() public {
        _deposit(alice, USER_CAP);
        _deposit(bob, 1e6);
        vm.prank(alice);
        vault.transferInVault(bob, USER_CAP - 1e6, "");
        assertEq(vault.balanceOf(bob), USER_CAP);
    }

    function test_Transfer_LoweredTotalCapDoesNotBlock() public {
        _deposit(alice, 100e6);
        vm.prank(owner);
        vault.setCaps(1e6, USER_CAP);
        vm.prank(alice);
        vault.transferInVault(bob, 50e6, "");
        assertEq(vault.balanceOf(bob), 50e6);
    }

    // ---------------------------------------------------------------- views / donations / native
    function test_Donation_NotCreditedAndSurplusReported() public {
        _deposit(alice, 100e6);
        usdc.mint(address(vault), 7e6);
        assertEq(vault.totalAssets(), 107e6);
        assertEq(vault.totalDeposits(), 100e6);
        assertEq(vault.solvencySurplus(), 7e6);
        assertEq(vault.balanceOf(address(vault)), 0);
    }

    function test_SolvencySurplus_ZeroWhenExactlyBacked() public {
        _deposit(alice, 100e6);
        assertEq(vault.solvencySurplus(), 0);
    }

    function test_SolvencySurplus_SaturatesAtZeroOnDeficit() public {
        _deposit(alice, 100e6);
        vm.prank(address(vault));
        usdc.transfer(bob, 10e6); // simulate token-level loss
        assertLt(vault.totalAssets(), vault.totalDeposits());
        assertEq(vault.solvencySurplus(), 0);
    }

    function test_NativeSendReverts() public {
        vm.deal(alice, 1 ether);
        vm.prank(alice);
        (bool ok,) = address(vault).call{value: 1 ether}("");
        assertFalse(ok);
        assertEq(address(vault).balance, 0);
    }
}
