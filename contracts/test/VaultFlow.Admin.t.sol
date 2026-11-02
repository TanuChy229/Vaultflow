// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {VaultFlow} from "../VaultFlow.sol";
import {VaultFlowTestBase, MockERC20, ReentrantToken} from "./VaultFlow.Base.t.sol";

contract VaultFlowAdminTest is VaultFlowTestBase {
    MockERC20 internal other;

    function setUp() public override {
        super.setUp();
        other = new MockERC20("Other", "OTH", 18);
    }

    function _unauth(address who) internal {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, who));
    }

    // ---------------------------------------------------------------- pause
    function test_Pause_OwnerPausesAndEmits() public {
        vm.expectEmit(false, false, false, true, address(vault));
        emit Pausable.Paused(owner);
        vm.prank(owner);
        vault.pause();
        assertTrue(vault.paused());
    }

    function test_Pause_NonOwnerReverts() public {
        _unauth(alice);
        vm.prank(alice);
        vault.pause();
    }

    function test_Unpause_OwnerUnpausesAndEmits() public {
        vm.prank(owner);
        vault.pause();
        vm.expectEmit(false, false, false, true, address(vault));
        emit Pausable.Unpaused(owner);
        vm.prank(owner);
        vault.unpause();
        assertFalse(vault.paused());
    }

    function test_Unpause_NonOwnerReverts() public {
        vm.prank(owner);
        vault.pause();
        _unauth(alice);
        vm.prank(alice);
        vault.unpause();
    }

    function test_Unpause_RevertsWhenNotPaused() public {
        vm.prank(owner);
        vm.expectRevert(Pausable.ExpectedPause.selector);
        vault.unpause();
    }

    function test_Pause_RevertsWhenAlreadyPaused() public {
        vm.startPrank(owner);
        vault.pause();
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.pause();
        vm.stopPrank();
    }

    function test_Paused_DepositBlocked() public {
        vm.prank(owner);
        vault.pause();
        vm.startPrank(alice);
        usdc.approve(address(vault), 1e6);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.deposit(1e6);
        vm.stopPrank();
    }

    function test_Paused_TransferInVaultBlocked() public {
        _deposit(alice, 10e6);
        vm.prank(owner);
        vault.pause();
        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.transferInVault(bob, 1e6, "");
    }

    function test_Paused_WithdrawStillAllowed() public {
        _deposit(alice, 10e6);
        vm.prank(owner);
        vault.pause();
        vm.prank(alice);
        vault.withdraw(4e6);
        assertEq(vault.balanceOf(alice), 6e6);
        assertEq(usdc.balanceOf(alice), FUNDS - 6e6);
    }

    function test_Paused_WithdrawToStillAllowed() public {
        _deposit(alice, 10e6);
        vm.prank(owner);
        vault.pause();
        vm.prank(alice);
        vault.withdrawTo(bob, 10e6);
        assertEq(vault.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(bob), FUNDS + 10e6);
    }

    function test_Unpause_ResumesDepositAndTransfer() public {
        vm.startPrank(owner);
        vault.pause();
        vault.unpause();
        vm.stopPrank();
        _deposit(alice, 10e6);
        vm.prank(alice);
        vault.transferInVault(bob, 1e6, "");
        assertEq(vault.balanceOf(bob), 1e6);
    }

    // ---------------------------------------------------------------- caps
    function test_SetCaps_UpdatesAndEmits() public {
        vm.expectEmit(false, false, false, true, address(vault));
        emit VaultFlow.CapsUpdated(5e6, 2e6);
        vm.prank(owner);
        vault.setCaps(5e6, 2e6);
        assertEq(vault.totalCap(), 5e6);
        assertEq(vault.userCap(), 2e6);
    }

    function test_SetCaps_NonOwnerReverts() public {
        _unauth(alice);
        vm.prank(alice);
        vault.setCaps(5e6, 2e6);
    }

    function test_SetCaps_ZeroTotalReverts() public {
        vm.prank(owner);
        vm.expectRevert(VaultFlow.ZeroCap.selector);
        vault.setCaps(0, 1);
    }

    function test_SetCaps_ZeroUserReverts() public {
        vm.prank(owner);
        vm.expectRevert(VaultFlow.ZeroCap.selector);
        vault.setCaps(1, 0);
    }

    function test_SetCaps_LoweringBelowBalancesKeepsWithdrawalsWorking() public {
        _deposit(alice, 50e6);
        vm.prank(owner);
        vault.setCaps(1e6, 1e6);
        assertEq(vault.balanceOf(alice), 50e6);
        vm.prank(alice);
        vault.withdraw(50e6);
        assertEq(usdc.balanceOf(alice), FUNDS);
    }

    // ---------------------------------------------------------------- rescue
    function test_Rescue_OtherTokenSucceedsAndEmits() public {
        other.mint(address(vault), 123);
        address dest = makeAddr("dest");
        vm.expectEmit(true, true, false, true, address(vault));
        emit VaultFlow.TokenRescued(address(other), dest, 100);
        vm.prank(owner);
        vault.rescueToken(address(other), dest, 100);
        assertEq(other.balanceOf(dest), 100);
        assertEq(other.balanceOf(address(vault)), 23);
    }

    function test_Rescue_WorksWhilePaused() public {
        other.mint(address(vault), 5);
        vm.startPrank(owner);
        vault.pause();
        vault.rescueToken(address(other), owner, 5);
        vm.stopPrank();
        assertEq(other.balanceOf(owner), 5);
    }

    function test_Rescue_UsdcForbiddenEvenWithDonation() public {
        usdc.mint(address(vault), 9e6);
        vm.prank(owner);
        vm.expectRevert(VaultFlow.USDCRescueForbidden.selector);
        vault.rescueToken(address(usdc), owner, 9e6);
        assertEq(vault.totalAssets(), 9e6);
    }

    function test_Rescue_UsdcForbiddenBeforeZeroChecks() public {
        vm.prank(owner);
        vm.expectRevert(VaultFlow.USDCRescueForbidden.selector);
        vault.rescueToken(address(usdc), address(0), 0);
    }

    function test_Rescue_NonOwnerReverts() public {
        other.mint(address(vault), 5);
        _unauth(alice);
        vm.prank(alice);
        vault.rescueToken(address(other), alice, 5);
    }

    function test_Rescue_ZeroTokenReverts() public {
        vm.prank(owner);
        vm.expectRevert(VaultFlow.ZeroAddress.selector);
        vault.rescueToken(address(0), owner, 1);
    }

    function test_Rescue_ZeroRecipientReverts() public {
        vm.prank(owner);
        vm.expectRevert(VaultFlow.ZeroAddress.selector);
        vault.rescueToken(address(other), address(0), 1);
    }

    function test_Rescue_ZeroAmountReverts() public {
        vm.prank(owner);
        vm.expectRevert(VaultFlow.InvalidAmount.selector);
        vault.rescueToken(address(other), owner, 0);
    }

    function test_Rescue_RevertsWhenVaultLacksTokens() public {
        vm.prank(owner);
        vm.expectRevert();
        vault.rescueToken(address(other), owner, 1);
    }

    // ---------------------------------------------------------------- ownership
    function test_TransferOwnership_IsTwoStep() public {
        vm.expectEmit(true, true, false, false, address(vault));
        emit Ownable2Step.OwnershipTransferStarted(owner, alice);
        vm.prank(owner);
        vault.transferOwnership(alice);
        assertEq(vault.owner(), owner);
        assertEq(vault.pendingOwner(), alice);

        vm.expectEmit(true, true, false, false, address(vault));
        emit Ownable.OwnershipTransferred(owner, alice);
        vm.prank(alice);
        vault.acceptOwnership();
        assertEq(vault.owner(), alice);
        assertEq(vault.pendingOwner(), address(0));
    }

    function test_TransferOwnership_NonOwnerReverts() public {
        _unauth(alice);
        vm.prank(alice);
        vault.transferOwnership(alice);
    }

    function test_AcceptOwnership_OnlyPendingOwner() public {
        vm.prank(owner);
        vault.transferOwnership(alice);
        _unauth(bob);
        vm.prank(bob);
        vault.acceptOwnership();
        assertEq(vault.owner(), owner);
    }

    function test_OldOwnerLosesAdminAfterAccept() public {
        vm.prank(owner);
        vault.transferOwnership(alice);
        vm.prank(alice);
        vault.acceptOwnership();
        _unauth(owner);
        vm.prank(owner);
        vault.pause();
        vm.prank(alice);
        vault.pause();
        assertTrue(vault.paused());
    }

    function test_PendingOwnerHasNoPowerBeforeAccept() public {
        vm.prank(owner);
        vault.transferOwnership(alice);
        _unauth(alice);
        vm.prank(alice);
        vault.pause();
    }

    function test_RenounceOwnership_AlwaysReverts() public {
        vm.prank(owner);
        vm.expectRevert(VaultFlow.RenounceDisabled.selector);
        vault.renounceOwnership();
        assertEq(vault.owner(), owner);
    }

    function test_RenounceOwnership_NonOwnerReverts() public {
        _unauth(alice);
        vm.prank(alice);
        vault.renounceOwnership();
    }

    // ---------------------------------------------------------------- reentrancy guard
    function _reentrantSetup() internal returns (ReentrantToken rt, VaultFlow v) {
        rt = new ReentrantToken();
        v = new VaultFlow(owner, address(rt), TOTAL_CAP, USER_CAP);
        rt.mint(alice, 1_000e6);
        rt.mint(address(rt), 1_000e6);
        vm.prank(alice);
        rt.approve(address(v), type(uint256).max);
    }

    function _assertBlocked(ReentrantToken rt) internal view {
        assertTrue(rt.attempted(), "reentry not attempted");
        assertFalse(rt.lastOk(), "reentry succeeded");
        assertEq(bytes4(rt.lastRet()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
    }

    function test_Reentrancy_DepositCannotReenterDeposit() public {
        (ReentrantToken rt, VaultFlow v) = _reentrantSetup();
        rt.arm(address(v), abi.encodeCall(VaultFlow.deposit, (1)));
        vm.prank(alice);
        v.deposit(100e6);
        _assertBlocked(rt);
        assertEq(v.balanceOf(alice), 100e6);
        assertEq(v.totalDeposits(), 100e6);
    }

    function test_Reentrancy_DepositCannotReenterWithdraw() public {
        (ReentrantToken rt, VaultFlow v) = _reentrantSetup();
        rt.arm(address(v), abi.encodeCall(VaultFlow.withdraw, (1)));
        vm.prank(alice);
        v.deposit(100e6);
        _assertBlocked(rt);
        assertEq(v.totalDeposits(), 100e6);
    }

    function test_Reentrancy_DepositCannotReenterTransferInVault() public {
        (ReentrantToken rt, VaultFlow v) = _reentrantSetup();
        rt.arm(address(v), abi.encodeCall(VaultFlow.transferInVault, (bob, 1, "")));
        vm.prank(alice);
        v.deposit(100e6);
        _assertBlocked(rt);
        assertEq(v.balanceOf(bob), 0);
    }

    function test_Reentrancy_WithdrawCannotReenterWithdraw() public {
        (ReentrantToken rt, VaultFlow v) = _reentrantSetup();
        vm.prank(alice);
        v.deposit(100e6);
        rt.arm(address(v), abi.encodeCall(VaultFlow.withdraw, (1)));
        vm.prank(alice);
        v.withdraw(10e6);
        _assertBlocked(rt);
        assertEq(v.balanceOf(alice), 90e6);
        assertEq(v.totalDeposits(), 90e6);
    }

    function test_Reentrancy_WithdrawToCannotReenterDeposit() public {
        (ReentrantToken rt, VaultFlow v) = _reentrantSetup();
        vm.prank(alice);
        v.deposit(100e6);
        rt.arm(address(v), abi.encodeCall(VaultFlow.deposit, (1)));
        vm.prank(alice);
        v.withdrawTo(bob, 10e6);
        _assertBlocked(rt);
        assertEq(rt.balanceOf(bob), 10e6);
    }

    function test_Reentrancy_WithdrawCannotReenterTransferInVault() public {
        (ReentrantToken rt, VaultFlow v) = _reentrantSetup();
        vm.prank(alice);
        v.deposit(100e6);
        rt.arm(address(v), abi.encodeCall(VaultFlow.transferInVault, (bob, 1, "")));
        vm.prank(alice);
        v.withdraw(10e6);
        _assertBlocked(rt);
        assertEq(v.balanceOf(bob), 0);
    }
}
