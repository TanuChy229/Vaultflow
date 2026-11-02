// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {VaultFlow} from "../VaultFlow.sol";
import {VaultFlowTestBase} from "./VaultFlow.Base.t.sol";

/// @dev Minimal ERC-20 with virtual transfer hooks, shared by the failure-mode tokens below.
abstract contract FTToken {
    uint8 public constant decimals = 6;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amt) external {
        totalSupply += amt;
        balanceOf[to] += amt;
    }

    function approve(address spender, uint256 amt) external virtual returns (bool) {
        allowance[msg.sender][spender] = amt;
        return true;
    }

    function transfer(address to, uint256 amt) external virtual returns (bool) {
        _move(msg.sender, to, amt);
        return true;
    }

    function transferFrom(address from, address to, uint256 amt) external virtual returns (bool) {
        uint256 a = allowance[from][msg.sender];
        require(a >= amt, "allowance");
        if (a != type(uint256).max) allowance[from][msg.sender] = a - amt;
        _move(from, to, amt);
        return true;
    }

    function _move(address from, address to, uint256 amt) internal {
        require(balanceOf[from] >= amt, "balance");
        balanceOf[from] -= amt;
        balanceOf[to] += amt;
    }
}

/// @dev USDC-like blocklist: transfer() reverts for blocked recipients; transferFrom() optionally reverts for blocked senders.
contract BlocklistToken is FTToken {
    mapping(address => bool) public blocked;
    bool public blockSenderOnTransferFrom;

    function setBlocked(address a, bool b) external {
        blocked[a] = b;
    }

    function setBlockSenderOnTransferFrom(bool b) external {
        blockSenderOnTransferFrom = b;
    }

    function transfer(address to, uint256 amt) external override returns (bool) {
        require(!blocked[to], "blocked recipient");
        _move(msg.sender, to, amt);
        return true;
    }

    function transferFrom(address from, address to, uint256 amt) external override returns (bool) {
        if (blockSenderOnTransferFrom) require(!blocked[from], "blocked sender");
        uint256 a = allowance[from][msg.sender];
        require(a >= amt, "allowance");
        if (a != type(uint256).max) allowance[from][msg.sender] = a - amt;
        _move(from, to, amt);
        return true;
    }
}

/// @dev Non-reverting failure mode: transfer()/transferFrom() return false (moving nothing) when `failing`.
contract FalseReturnToken is FTToken {
    bool public failing;

    function setFailing(bool f) external {
        failing = f;
    }

    function transfer(address to, uint256 amt) external override returns (bool) {
        if (failing) return false;
        _move(msg.sender, to, amt);
        return true;
    }

    function transferFrom(address from, address to, uint256 amt) external override returns (bool) {
        if (failing) return false;
        uint256 a = allowance[from][msg.sender];
        require(a >= amt, "allowance");
        if (a != type(uint256).max) allowance[from][msg.sender] = a - amt;
        _move(from, to, amt);
        return true;
    }
}

/// @dev Global kill switch: transfer/transferFrom revert while set.
contract KillSwitchToken is FTToken {
    bool public killed;

    function setKilled(bool k) external {
        killed = k;
    }

    function transfer(address to, uint256 amt) external override returns (bool) {
        require(!killed, "killed");
        _move(msg.sender, to, amt);
        return true;
    }

    function transferFrom(address from, address to, uint256 amt) external override returns (bool) {
        require(!killed, "killed");
        uint256 a = allowance[from][msg.sender];
        require(a >= amt, "allowance");
        if (a != type(uint256).max) allowance[from][msg.sender] = a - amt;
        _move(from, to, amt);
        return true;
    }
}

contract VaultFlowFailedTransfersTest is VaultFlowTestBase {
    address internal dave = makeAddr("dave");
    address internal eve = makeAddr("eve");

    BlocklistToken internal bt;
    VaultFlow internal bv;
    FalseReturnToken internal ft;
    VaultFlow internal fv;
    KillSwitchToken internal kt;
    VaultFlow internal kv;

    function setUp() public override {
        super.setUp();
        bt = new BlocklistToken();
        bv = new VaultFlow(owner, address(bt), TOTAL_CAP, USER_CAP);
        ft = new FalseReturnToken();
        fv = new VaultFlow(owner, address(ft), TOTAL_CAP, USER_CAP);
        kt = new KillSwitchToken();
        kv = new VaultFlow(owner, address(kt), TOTAL_CAP, USER_CAP);

        address[3] memory us = [alice, bob, carol];
        for (uint256 i; i < 3; ++i) {
            bt.mint(us[i], FUNDS);
            ft.mint(us[i], FUNDS);
            kt.mint(us[i], FUNDS);
        }
    }

    // ----- helpers -----

    function _dep(VaultFlow v, address token, address user, uint256 amt) internal {
        vm.startPrank(user);
        FTToken(token).approve(address(v), amt);
        v.deposit(amt);
        vm.stopPrank();
    }

    struct Snap {
        uint256 la;
        uint256 lb;
        uint256 td;
        uint256 wa;
        uint256 wb;
        uint256 vb;
    }

    function _snap(VaultFlow v, FTToken t, address a, address b) internal view returns (Snap memory s) {
        s = Snap(v.balanceOf(a), v.balanceOf(b), v.totalDeposits(), t.balanceOf(a), t.balanceOf(b), t.balanceOf(address(v)));
    }

    function _assertSame(Snap memory x, Snap memory y) internal pure {
        assertEq(y.la, x.la);
        assertEq(y.lb, x.lb);
        assertEq(y.td, x.td);
        assertEq(y.wa, x.wa);
        assertEq(y.wb, x.wb);
        assertEq(y.vb, x.vb);
    }

    // ----- deposit failures -----

    function test_DepositRevertsAtomicallyWhenTransferFromReverts() public {
        _dep(bv, address(bt), bob, 200e6);
        bt.setBlockSenderOnTransferFrom(true);
        bt.setBlocked(alice, true);

        Snap memory s0 = _snap(bv, bt, alice, bob);
        vm.startPrank(alice);
        bt.approve(address(bv), 100e6);
        vm.expectRevert(bytes("blocked sender"));
        bv.deposit(100e6);
        vm.stopPrank();

        _assertSame(s0, _snap(bv, bt, alice, bob));
        assertEq(bv.balanceOf(alice), 0);
        assertEq(bv.totalDeposits(), 200e6);
    }

    function test_DepositRevertsAtomicallyWhenTransferFromReturnsFalse() public {
        _dep(fv, address(ft), bob, 200e6);
        ft.setFailing(true);

        Snap memory s0 = _snap(fv, ft, alice, bob);
        vm.startPrank(alice);
        ft.approve(address(fv), 100e6);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(ft)));
        fv.deposit(100e6);
        vm.stopPrank();

        _assertSame(s0, _snap(fv, ft, alice, bob));
    }

    function test_DepositRevertsWhenKillSwitchSet() public {
        kt.setKilled(true);
        vm.startPrank(alice);
        kt.approve(address(kv), 100e6);
        vm.expectRevert(bytes("killed"));
        kv.deposit(100e6);
        vm.stopPrank();
        assertEq(kv.balanceOf(alice), 0);
        assertEq(kv.totalDeposits(), 0);
        assertEq(kt.balanceOf(alice), FUNDS);
        assertEq(kt.balanceOf(address(kv)), 0);
    }

    function test_DepositMoreThanWalletBalanceReverts() public {
        usdc.mint(dave, 10e6);
        vm.startPrank(dave);
        usdc.approve(address(vault), 50e6);
        vm.expectRevert(bytes("balance"));
        vault.deposit(50e6);
        vm.stopPrank();
        assertEq(vault.balanceOf(dave), 0);
        assertEq(vault.totalDeposits(), 0);
        assertEq(usdc.balanceOf(dave), 10e6);
        assertEq(usdc.balanceOf(address(vault)), 0);
    }

    // ----- withdraw failures -----

    function test_WithdrawToBlocklistedRecipientRevertsThenWithdrawToOtherSucceeds() public {
        _dep(bv, address(bt), alice, 300e6);
        bt.setBlocked(alice, true);

        vm.prank(alice);
        vm.expectRevert(bytes("blocked recipient"));
        bv.withdraw(100e6);
        assertEq(bv.balanceOf(alice), 300e6);
        assertEq(bv.totalDeposits(), 300e6);
        assertEq(bt.balanceOf(address(bv)), 300e6);
        assertEq(bt.balanceOf(alice), FUNDS - 300e6);

        vm.prank(alice);
        vm.expectRevert(bytes("blocked recipient"));
        bv.withdrawTo(alice, 100e6);
        assertEq(bv.balanceOf(alice), 300e6);

        vm.expectEmit(true, true, false, true, address(bv));
        emit VaultFlow.Withdrawn(alice, eve, 100e6);
        vm.prank(alice);
        bv.withdrawTo(eve, 100e6);

        assertEq(bv.balanceOf(alice), 200e6);
        assertEq(bv.totalDeposits(), 200e6);
        assertEq(bt.balanceOf(eve), 100e6);
        assertEq(bt.balanceOf(address(bv)), 200e6);
    }

    function test_WithdrawWhenTokenReturnsFalseRevertsStateUnchanged() public {
        _dep(fv, address(ft), alice, 300e6);
        ft.setFailing(true);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(ft)));
        fv.withdraw(100e6);
        assertEq(fv.balanceOf(alice), 300e6);
        assertEq(fv.totalDeposits(), 300e6);
        assertEq(ft.balanceOf(address(fv)), 300e6);
        assertEq(ft.balanceOf(alice), FUNDS - 300e6);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(ft)));
        fv.withdrawTo(eve, 100e6);
        assertEq(fv.balanceOf(alice), 300e6);
        assertEq(fv.totalDeposits(), 300e6);

        // Recovers once the token works again.
        ft.setFailing(false);
        vm.prank(alice);
        fv.withdraw(100e6);
        assertEq(fv.balanceOf(alice), 200e6);
        assertEq(fv.totalDeposits(), 200e6);
    }

    function test_WithdrawWhenKillSwitchSetRevertsStateUnchanged() public {
        _dep(kv, address(kt), alice, 300e6);
        kt.setKilled(true);
        vm.prank(alice);
        vm.expectRevert(bytes("killed"));
        kv.withdraw(100e6);
        assertEq(kv.balanceOf(alice), 300e6);
        assertEq(kv.totalDeposits(), 300e6);
        assertEq(kt.balanceOf(address(kv)), 300e6);

        kt.setKilled(false);
        vm.prank(alice);
        kv.withdraw(300e6);
        assertEq(kv.balanceOf(alice), 0);
        assertEq(kv.totalDeposits(), 0);
    }

    function test_WithdrawNotAffectedByPauseWhenTokenWorks() public {
        _dep(bv, address(bt), alice, 300e6);
        vm.prank(owner);
        bv.pause();

        vm.prank(alice);
        bv.withdraw(100e6);
        assertEq(bv.balanceOf(alice), 200e6);
        assertEq(bv.totalDeposits(), 200e6);
        assertEq(bt.balanceOf(alice), FUNDS - 200e6);

        vm.prank(alice);
        bv.withdrawTo(eve, 200e6);
        assertEq(bv.balanceOf(alice), 0);
        assertEq(bv.totalDeposits(), 0);
        assertEq(bt.balanceOf(eve), 200e6);
    }

    function test_BlocklistedUserCannotGriefOthersWithdrawals() public {
        _dep(bv, address(bt), alice, 300e6);
        _dep(bv, address(bt), bob, 400e6);
        _dep(bv, address(bt), carol, 500e6);

        bt.setBlocked(alice, true);
        bt.setBlockSenderOnTransferFrom(true);

        // Alice's own failed withdrawal leaves everything intact.
        vm.prank(alice);
        vm.expectRevert(bytes("blocked recipient"));
        bv.withdraw(300e6);
        assertEq(bv.totalDeposits(), 1200e6);

        // Alice's blocked deposit attempt is isolated too.
        vm.startPrank(alice);
        bt.approve(address(bv), 10e6);
        vm.expectRevert(bytes("blocked sender"));
        bv.deposit(10e6);
        vm.stopPrank();

        // Bob and Carol fully exit.
        vm.prank(bob);
        bv.withdraw(400e6);
        vm.prank(carol);
        bv.withdraw(500e6);
        assertEq(bv.balanceOf(bob), 0);
        assertEq(bv.balanceOf(carol), 0);
        assertEq(bv.balanceOf(alice), 300e6);
        assertEq(bv.totalDeposits(), 300e6);
        assertEq(bt.balanceOf(address(bv)), 300e6);

        // Alice can still exit to an unblocked address, fully draining her claim.
        vm.prank(alice);
        bv.withdrawTo(eve, 300e6);
        assertEq(bv.totalDeposits(), 0);
        assertEq(bt.balanceOf(address(bv)), 0);
    }

    function test_ZeroLedgerWithdrawCannotDrainOthersFunds() public {
        _dep(bv, address(bt), alice, 5_000e6);
        _dep(bv, address(bt), bob, 5_000e6);
        uint256 vaultBal = bt.balanceOf(address(bv));
        assertEq(vaultBal, 10_000e6);

        vm.startPrank(dave);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InsufficientBalance.selector, 0, 1));
        bv.withdraw(1);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InsufficientBalance.selector, 0, vaultBal));
        bv.withdraw(vaultBal);
        vm.expectRevert(abi.encodeWithSelector(VaultFlow.InsufficientBalance.selector, 0, 5_000e6));
        bv.withdrawTo(dave, 5_000e6);
        vm.stopPrank();

        assertEq(bt.balanceOf(address(bv)), vaultBal);
        assertEq(bt.balanceOf(dave), 0);
        assertEq(bv.totalDeposits(), 10_000e6);
        assertEq(bv.balanceOf(alice), 5_000e6);
        assertEq(bv.balanceOf(bob), 5_000e6);
    }

    // ----- rescueToken -----

    function test_RescueRevertingNonUsdcTokenRevertsCleanly() public {
        KillSwitchToken junk = new KillSwitchToken();
        junk.mint(address(bv), 100e6);
        junk.setKilled(true);

        vm.prank(owner);
        vm.expectRevert(bytes("killed"));
        bv.rescueToken(address(junk), eve, 100e6);
        assertEq(junk.balanceOf(address(bv)), 100e6);
        assertEq(junk.balanceOf(eve), 0);

        // Clean again after un-killing.
        junk.setKilled(false);
        vm.prank(owner);
        bv.rescueToken(address(junk), eve, 100e6);
        assertEq(junk.balanceOf(eve), 100e6);
    }

    function test_RescueTokenReturningFalseRevertsWithSafeERC20Error() public {
        FalseReturnToken junk = new FalseReturnToken();
        junk.mint(address(bv), 100e6);
        junk.setFailing(true);

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(junk)));
        bv.rescueToken(address(junk), eve, 100e6);
        assertEq(junk.balanceOf(address(bv)), 100e6);
    }

    function test_RescueBlocklistedRecipientRevertsAndLedgerUntouched() public {
        _dep(bv, address(bt), alice, 300e6);
        BlocklistToken junk = new BlocklistToken();
        junk.mint(address(bv), 100e6);
        junk.setBlocked(eve, true);

        vm.prank(owner);
        vm.expectRevert(bytes("blocked recipient"));
        bv.rescueToken(address(junk), eve, 100e6);
        assertEq(junk.balanceOf(address(bv)), 100e6);
        assertEq(bv.totalDeposits(), 300e6);
        assertEq(bv.balanceOf(alice), 300e6);
    }
}
