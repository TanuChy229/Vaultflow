// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {VaultFlowPay} from "../VaultFlowPay.sol";
import {PayToken} from "./VaultFlowPay.Mocks.t.sol";

contract VaultFlowPayHandler is Test {
    struct Key {
        address payer;
        address payee;
        bytes32 invoice;
    }

    struct Snap {
        uint64 paidAt;
        uint96 amount;
    }

    VaultFlowPay public immutable payC;
    PayToken public immutable usdc;

    address[] internal actors;
    bytes32[4] internal invoices;

    Key[] internal keys;
    mapping(bytes32 => Snap) internal snaps;
    mapping(bytes32 => bool) internal seen;

    uint256 public ghostTotalPaid;
    uint256 public successCount;
    uint256 public duplicateAccepted; // must stay 0
    uint256 public overLongMemoAccepted; // must stay 0

    constructor(VaultFlowPay payC_, PayToken usdc_) {
        payC = payC_;
        usdc = usdc_;
        actors.push(makeAddr("h-a"));
        actors.push(makeAddr("h-b"));
        actors.push(makeAddr("h-c"));
        invoices = [bytes32(0), keccak256("i1"), keccak256("i2"), keccak256("i3")];
        for (uint256 i; i < actors.length; ++i) {
            usdc.mint(actors[i], type(uint96).max);
            vm.prank(actors[i]);
            usdc.approve(address(payC), type(uint256).max);
        }
    }

    function pay(uint256 payerSeed, uint256 payeeSeed, uint256 amount, uint256 invSeed, uint256 memoLen, uint256 dt)
        external
    {
        skip(bound(dt, 0, 1 days));
        address payer = actors[payerSeed % actors.length];
        // payee: any actor, or the pay contract itself (to exercise the revert path)
        address payee = payeeSeed % 4 == 3 ? address(payC) : actors[payeeSeed % actors.length];
        amount = bound(amount, 1, 1_000e6);
        bytes32 inv = invoices[invSeed % 4];
        memoLen = bound(memoLen, 0, 160);

        bool alreadyPaid = payC.isPaid(payer, payee, inv);

        vm.prank(payer);
        try payC.pay(payee, amount, inv, string(new bytes(memoLen))) {
            successCount++;
            ghostTotalPaid += amount;
            if (memoLen > 140) overLongMemoAccepted++;
            if (inv != bytes32(0)) {
                if (alreadyPaid) duplicateAccepted++;
                bytes32 id = keccak256(abi.encode(payer, payee, inv));
                if (!seen[id]) {
                    seen[id] = true;
                    keys.push(Key(payer, payee, inv));
                    VaultFlowPay.Payment memory p = payC.getPayment(payer, payee, inv);
                    snaps[id] = Snap(p.paidAt, p.amount);
                }
            }
        } catch {}
    }

    function keyCount() external view returns (uint256) {
        return keys.length;
    }

    function keyAt(uint256 i) external view returns (Key memory, Snap memory) {
        Key memory k = keys[i];
        return (k, snaps[keccak256(abi.encode(k.payer, k.payee, k.invoice))]);
    }
}

contract VaultFlowPayInvariantTest is Test {
    VaultFlowPay internal payC;
    PayToken internal usdc;
    VaultFlowPayHandler internal handler;
    uint256 internal initialSupply;

    function setUp() public {
        usdc = new PayToken(6);
        payC = new VaultFlowPay(address(usdc));
        handler = new VaultFlowPayHandler(payC, usdc);
        initialSupply = usdc.totalSupply();
        targetContract(address(handler));
    }

    /// PROPERTY: the pass-through contract never holds USDC.
    function invariant_ContractHoldsNoUsdc() public view {
        assertEq(usdc.balanceOf(address(payC)), 0);
    }

    /// PROPERTY: payments only move tokens; total supply is conserved.
    function invariant_SupplyConserved() public view {
        assertEq(usdc.totalSupply(), initialSupply);
    }

    /// PROPERTY: a paid invoice stays paid, and its receipt never changes (monotonic).
    function invariant_IsPaidMonotonicAndReceiptsImmutable() public view {
        uint256 n = handler.keyCount();
        for (uint256 i; i < n; ++i) {
            (VaultFlowPayHandler.Key memory k, VaultFlowPayHandler.Snap memory s) = handler.keyAt(i);
            assertTrue(payC.isPaid(k.payer, k.payee, k.invoice));
            VaultFlowPay.Payment memory p = payC.getPayment(k.payer, k.payee, k.invoice);
            assertEq(p.payer, k.payer);
            assertEq(uint256(p.paidAt), uint256(s.paidAt));
            assertEq(uint256(p.amount), uint256(s.amount));
        }
    }

    /// PROPERTY: the zero invoice is never recorded.
    function invariant_ZeroInvoiceNeverRecorded() public view {
        // handler keys never include bytes32(0); also check directly for its actors.
        uint256 n = handler.keyCount();
        for (uint256 i; i < n; ++i) {
            (VaultFlowPayHandler.Key memory k,) = handler.keyAt(i);
            assertTrue(k.invoice != bytes32(0));
            assertFalse(payC.isPaid(k.payer, k.payee, bytes32(0)));
        }
    }

    /// PROPERTY: no duplicate nonzero (payer,payee,invoice) payment and no over-long memo is ever accepted.
    function invariant_NoDuplicateOrOverlongAccepted() public view {
        assertEq(handler.duplicateAccepted(), 0);
        assertEq(handler.overLongMemoAccepted(), 0);
    }
}
