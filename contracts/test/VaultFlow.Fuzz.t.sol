// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {VaultFlow} from "../VaultFlow.sol";
import {VaultFlowTestBase} from "./VaultFlow.Base.t.sol";

contract VaultFlowFuzzTest is VaultFlowTestBase {
    function testFuzz_Deposit_Arithmetic(uint256 amt) public {
        amt = bound(amt, 1, USER_CAP);
        _deposit(alice, amt);
        assertEq(vault.balanceOf(alice), amt);
        assertEq(vault.totalDeposits(), amt);
        assertEq(vault.totalAssets(), amt);
        assertEq(usdc.balanceOf(alice), FUNDS - amt);
    }

    function testFuzz_Deposit_RevertsAboveUserCap(uint256 amt) public {
        // Stay within totalCap: the total-cap check runs first.
        amt = bound(amt, USER_CAP + 1, TOTAL_CAP);
        vm.startPrank(alice);
        usdc.approve(address(vault), amt);
        vm.expectRevert(VaultFlow.UserCapExceeded.selector);
        vault.deposit(amt);
        vm.stopPrank();
    }

    function testFuzz_Deposit_RevertsAboveTotalCap(uint256 totalCap, uint256 amt) public {
        totalCap = bound(totalCap, 1, USER_CAP);
        amt = bound(amt, totalCap + 1, type(uint256).max);
        vm.prank(owner);
        vault.setCaps(totalCap, USER_CAP);
        vm.startPrank(alice);
        usdc.approve(address(vault), amt);
        vm.expectRevert(VaultFlow.TotalCapExceeded.selector);
        vault.deposit(amt);
        vm.stopPrank();
    }

    function testFuzz_DepositWithdraw_RoundTrip(uint256 dep, uint256 wd) public {
        dep = bound(dep, 1, USER_CAP);
        wd = bound(wd, 1, dep);
        _deposit(alice, dep);
        vm.prank(alice);
        vault.withdraw(wd);
        assertEq(vault.balanceOf(alice), dep - wd);
        assertEq(vault.totalDeposits(), dep - wd);
        assertEq(vault.totalAssets(), dep - wd);
        assertEq(usdc.balanceOf(alice), FUNDS - dep + wd);
    }

    function testFuzz_Withdraw_RevertsAboveBalance(uint256 dep, uint256 wd) public {
        dep = bound(dep, 1, USER_CAP);
        wd = bound(wd, dep + 1, type(uint256).max);
        _deposit(alice, dep);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InsufficientBalance.selector, dep, wd));
        vault.withdraw(wd);
    }

    function testFuzz_WithdrawTo_PaysRecipient(address to, uint256 dep, uint256 wd) public {
        vm.assume(to != address(0) && to != address(vault) && to != address(usdc));
        dep = bound(dep, 1, USER_CAP);
        wd = bound(wd, 1, dep);
        uint256 before = usdc.balanceOf(to);
        _deposit(alice, dep);
        vm.prank(alice);
        vault.withdrawTo(to, wd);
        assertEq(usdc.balanceOf(to), before + wd);
        assertEq(vault.balanceOf(alice), dep - wd);
        assertEq(vault.totalDeposits(), dep - wd);
    }

    function testFuzz_TransferInVault_ConservesTotals(uint256 dep, uint256 amt) public {
        dep = bound(dep, 1, USER_CAP);
        amt = bound(amt, 1, dep);
        _deposit(alice, dep);
        vm.prank(alice);
        vault.transferInVault(bob, amt, "x");
        assertEq(vault.balanceOf(alice), dep - amt);
        assertEq(vault.balanceOf(bob), amt);
        assertEq(vault.balanceOf(alice) + vault.balanceOf(bob), vault.totalDeposits());
        assertEq(vault.totalDeposits(), dep);
        assertEq(vault.totalAssets(), dep);
    }

    function testFuzz_TransferInVault_RespectsRecipientCap(uint256 bobDep, uint256 amt) public {
        bobDep = bound(bobDep, 1, USER_CAP);
        _deposit(bob, bobDep);
        _deposit(alice, USER_CAP);
        uint256 room = USER_CAP - bobDep;
        amt = bound(amt, 1, USER_CAP);
        vm.prank(alice);
        if (amt > room) {
            vm.expectRevert(VaultFlow.UserCapExceeded.selector);
            vault.transferInVault(bob, amt, "");
        } else {
            vault.transferInVault(bob, amt, "");
            assertEq(vault.balanceOf(bob), bobDep + amt);
        }
    }

    function testFuzz_TransferInVault_MemoBoundary(uint256 len) public {
        len = bound(len, 0, 400);
        _deposit(alice, 10e6);
        string memory m = _memo(len);
        vm.prank(alice);
        if (len > 140) {
            vm.expectRevert(abi.encodeWithSelector(VaultFlow.MemoTooLong.selector, len));
            vault.transferInVault(bob, 1e6, m);
        } else {
            vault.transferInVault(bob, 1e6, m);
            assertEq(vault.balanceOf(bob), 1e6);
        }
    }

    function testFuzz_Donations_NeverCreditedOrWithdrawableByOthers(uint256 donation, uint256 dep) public {
        donation = bound(donation, 0, 1e15);
        dep = bound(dep, 1, USER_CAP);
        _deposit(alice, dep);
        usdc.mint(address(vault), donation);
        assertEq(vault.totalDeposits(), dep);
        assertEq(vault.totalAssets(), dep + donation);
        assertEq(vault.solvencySurplus(), donation);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InsufficientBalance.selector, 0, 1));
        vault.withdraw(1);
    }
}
