// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {VaultFlow} from "../VaultFlow.sol";
import {MockERC20} from "./VaultFlow.Base.t.sol";

/// @dev Bounded action surface driven by the invariant fuzzer.
contract VaultFlowHandler is Test {
    VaultFlow public vault;
    MockERC20 public usdc;
    address public owner;
    address[] public actors;

    uint256 public ghostDonated;
    uint256 public ghostDeposited;
    uint256 public ghostWithdrawn;

    constructor(VaultFlow v, MockERC20 u, address o) {
        vault = v;
        usdc = u;
        owner = o;
        for (uint256 i = 0; i < 4; i++) {
            address a = makeAddr(string(abi.encodePacked("actor", vm.toString(i))));
            actors.push(a);
            usdc.mint(a, 10_000_000e6);
        }
    }

    function actorsLength() external view returns (uint256) {
        return actors.length;
    }

    function _actor(uint256 seed) internal view returns (address) {
        return actors[seed % actors.length];
    }

    function deposit(uint256 seed, uint256 amt) external {
        address a = _actor(seed);
        uint256 userRoom = vault.userCap() > vault.balanceOf(a) ? vault.userCap() - vault.balanceOf(a) : 0;
        uint256 totalRoom = vault.totalCap() > vault.totalDeposits() ? vault.totalCap() - vault.totalDeposits() : 0;
        uint256 room = userRoom < totalRoom ? userRoom : totalRoom;
        if (room == 0 || vault.paused()) return;
        amt = bound(amt, 1, room);
        vm.startPrank(a);
        usdc.approve(address(vault), amt);
        vault.deposit(amt);
        vm.stopPrank();
        ghostDeposited += amt;
    }

    function withdraw(uint256 seed, uint256 amt) external {
        address a = _actor(seed);
        uint256 bal = vault.balanceOf(a);
        if (bal == 0) return;
        amt = bound(amt, 1, bal);
        vm.prank(a);
        vault.withdraw(amt);
        ghostWithdrawn += amt;
    }

    function withdrawTo(uint256 seed, uint256 toSeed, uint256 amt) external {
        address a = _actor(seed);
        uint256 bal = vault.balanceOf(a);
        if (bal == 0) return;
        amt = bound(amt, 1, bal);
        address to = _actor(toSeed);
        vm.prank(a);
        vault.withdrawTo(to, amt);
        ghostWithdrawn += amt;
    }

    function transferInVault(uint256 seed, uint256 toSeed, uint256 amt) external {
        address a = _actor(seed);
        address to = _actor(toSeed);
        uint256 bal = vault.balanceOf(a);
        if (a == to || bal == 0 || vault.paused()) return;
        uint256 room = vault.userCap() > vault.balanceOf(to) ? vault.userCap() - vault.balanceOf(to) : 0;
        uint256 max = bal < room ? bal : room;
        if (max == 0) return;
        amt = bound(amt, 1, max);
        vm.prank(a);
        vault.transferInVault(to, amt, "inv");
    }

    function donate(uint256 amt) external {
        amt = bound(amt, 0, 1_000e6);
        usdc.mint(address(vault), amt);
        ghostDonated += amt;
    }

    function setCaps(uint256 t, uint256 u) external {
        t = bound(t, 1, 5_000_000e6);
        u = bound(u, 1, 1_000_000e6);
        vm.prank(owner);
        vault.setCaps(t, u);
    }

    function togglePause(bool p) external {
        if (p == vault.paused()) return;
        vm.prank(owner);
        if (p) vault.pause();
        else vault.unpause();
    }
}

contract VaultFlowInvariantTest is Test {
    VaultFlow internal vault;
    MockERC20 internal usdc;
    VaultFlowHandler internal handler;
    address internal owner = makeAddr("owner");

    function setUp() public {
        usdc = new MockERC20("USD Coin", "USDC", 6);
        vault = new VaultFlow(owner, address(usdc), 1_000_000e6, 400_000e6);
        handler = new VaultFlowHandler(vault, usdc, owner);
        targetContract(address(handler));
    }

    function _sumBalances() internal view returns (uint256 sum) {
        uint256 n = handler.actorsLength();
        for (uint256 i = 0; i < n; i++) {
            sum += vault.balanceOf(handler.actors(i));
        }
    }

    /// totalDeposits always equals the sum of ledger balances.
    function invariant_TotalDepositsEqualsSumOfBalances() public view {
        assertEq(vault.totalDeposits(), _sumBalances());
    }

    /// The vault is always fully backed.
    function invariant_AssetsCoverDeposits() public view {
        assertGe(vault.totalAssets(), vault.totalDeposits());
    }

    /// Ghost accounting: assets = deposits in - withdrawals out + donations.
    function invariant_AssetsMatchGhostFlows() public view {
        assertEq(
            vault.totalAssets(),
            handler.ghostDeposited() - handler.ghostWithdrawn() + handler.ghostDonated()
        );
        assertEq(vault.totalDeposits(), handler.ghostDeposited() - handler.ghostWithdrawn());
    }
}
