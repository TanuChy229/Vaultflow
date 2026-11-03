// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title VaultFlowPay
 * @notice Immutable, pass-through USDC payments with optional invoice receipts.
 * @dev Trust model: there is no owner, admin, pause, upgrade, fee or rescue.
 * Payment funds are never held: USDC moves directly from caller to recipient.
 * Tokens sent to this contract by mistake are unrecoverable, as is any forced
 * native currency. There is no receive or fallback function.
 * The configured token is trusted for correct balances and transfers, but not
 * availability; issuer restrictions can revert payments. Checking code and six
 * decimals does not authenticate USDC: deployers must supply the intended token.
 * An outsider cannot consume another payer's invoice; the same payer cannot pay
 * the same recipient invoice twice. Different payers may each pay the same invoice
 * ID, so recipients must verify receipt payer and amount, not merely invoice
 * existence. Memos are public byte strings.
 */
contract VaultFlowPay is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice A required nonzero token or recipient address was zero.
    error ZeroAddress();

    /// @notice The proposed token address has no deployed code.
    /// @param token Proposed token address.
    error TokenHasNoCode(address token);

    /// @notice The token does not report six decimal places.
    /// @param decimals Reported decimal places.
    error InvalidDecimals(uint8 decimals);

    /// @notice The recipient is this contract or the caller.
    /// @param recipient Rejected recipient address.
    error InvalidRecipient(address recipient);

    /// @notice The amount is zero or exceeds the uint96 receipt limit.
    /// @param amount Supplied payment amount.
    /// @param maximum Maximum permitted payment amount.
    error InvalidAmount(uint256 amount, uint256 maximum);

    /// @notice The memo exceeds 140 bytes.
    /// @param length Supplied memo length in bytes, not characters.
    error MemoTooLong(uint256 length);

    /// @notice A nonzero invoice has already been paid by this payer for this recipient.
    /// @param payer Caller whose payment already funded the invoice.
    /// @param payee Recipient whose invoice was paid.
    /// @param invoiceId Previously paid invoice identifier.
    error InvoiceAlreadyPaid(address payer, address payee, bytes32 invoiceId);

    /// @notice The recipient balance did not increase by the requested amount.
    /// @dev A decreased balance is reported as zero received.
    /// @param expected Requested amount in six-decimal USDC base units.
    /// @param received Observed increase, or zero if the balance decreased.
    error UnexpectedReceivedAmount(uint256 expected, uint256 received);

    /// @notice Emitted only after an exact USDC payment succeeds.
    /// @param payer Caller whose USDC funded the payment.
    /// @param payee Recipient of the USDC.
    /// @param amount Amount in six-decimal USDC base units.
    /// @param invoiceId Invoice identifier, or zero for an unrecorded payment.
    /// @param memo Public memo of at most 140 bytes.
    event PaymentMade(
        address indexed payer,
        address indexed payee,
        uint256 amount,
        bytes32 indexed invoiceId,
        string memo
    );

    /// @notice Receipt for a nonzero invoice; payer and recipient are mapping keys.
    /// @dev Occupies two storage slots. An all-zero receipt means unpaid.
    struct Payment {
        /// @notice Caller who funded the payment.
        address payer;
        /// @notice Payment block timestamp in seconds; zero means unpaid.
        uint64 paidAt;
        /// @notice Paid amount in six-decimal USDC base units.
        uint96 amount;
    }

    /// @notice Immutable ERC-20 USDC token used for every payment.
    IERC20 public immutable usdc;

    /// @dev Receipts keyed by payer, recipient and nonzero invoice identifier.
    mapping(address payer => mapping(address payee => mapping(bytes32 invoiceId => Payment))) private _payments;

    /**
     * @notice Fixes the sole token address for the lifetime of this contract.
     * @dev Reverts for zero, missing code or decimals other than six.
     * A failing or malformed decimals() call also reverts construction.
     * @param usdc_ Address of the intended six-decimal USDC ERC-20 contract.
     */
    constructor(address usdc_) {
        if (usdc_ == address(0)) revert ZeroAddress();
        if (usdc_.code.length == 0) revert TokenHasNoCode(usdc_);
        uint8 decimals = IERC20Metadata(usdc_).decimals();
        if (decimals != 6) revert InvalidDecimals(decimals);
        usdc = IERC20(usdc_);
    }

    /**
     * @notice Pays a recipient directly from the caller's approved USDC balance.
     * @dev Requires prior allowance. Nonzero invoices are recorded before token
     * interactions; any transfer or balance-check failure rolls back the receipt.
     * Each nonzero invoice is unique per payer and recipient; different payers may
     * each pay it, so recipients must verify receipt payer and amount.
     * Zero invoices are event-only and may be used repeatedly. No funds are pulled
     * from anyone other than the caller or transferred through this contract.
     * @param to Nonzero recipient other than the caller or this contract.
     * @param amount USDC base units, from one through type(uint96).max inclusive.
     * @param invoiceId Payer-and-recipient-scoped unique invoice, or zero for no invoice.
     * @param memo Public memo, limited to 140 bytes rather than characters.
     */
    function pay(address to, uint256 amount, bytes32 invoiceId, string calldata memo)
        external
        nonReentrant
    {
        if (to == address(0)) revert ZeroAddress();
        if (to == address(this) || to == msg.sender) revert InvalidRecipient(to);
        if (amount == 0 || amount > type(uint96).max) revert InvalidAmount(amount, type(uint96).max);
        if (bytes(memo).length > 140) revert MemoTooLong(bytes(memo).length);

        if (invoiceId != bytes32(0)) {
            if (_payments[msg.sender][to][invoiceId].paidAt != 0) {
                revert InvoiceAlreadyPaid(msg.sender, to, invoiceId);
            }
            _payments[msg.sender][to][invoiceId] = Payment({
                payer: msg.sender,
                paidAt: uint64(block.timestamp),
                amount: uint96(amount)
            });
        }

        uint256 balanceBefore = usdc.balanceOf(to);
        usdc.safeTransferFrom(msg.sender, to, amount);
        uint256 balanceAfter = usdc.balanceOf(to);
        if (balanceAfter < balanceBefore) revert UnexpectedReceivedAmount(amount, 0);
        uint256 received = balanceAfter - balanceBefore;
        if (received != amount) revert UnexpectedReceivedAmount(amount, received);

        emit PaymentMade(msg.sender, to, amount, invoiceId, memo);
    }

    /**
     * @notice Reports whether a payer has paid a recipient's nonzero invoice.
     * @param payer Caller whose payment funded the invoice.
     * @param payee Recipient associated with the invoice.
     * @param invoiceId Invoice identifier; zero always returns false.
     * @return paid True if a stored receipt has a nonzero payment timestamp.
     */
    function isPaid(address payer, address payee, bytes32 invoiceId) external view returns (bool paid) {
        return _payments[payer][payee][invoiceId].paidAt != 0;
    }

    /**
     * @notice Returns the receipt for a payer-and-recipient-scoped invoice.
     * @param payer Caller whose payment funded the invoice.
     * @param payee Recipient associated with the invoice, not repeated in storage.
     * @param invoiceId Invoice identifier; zero is never recorded.
     * @return payment Stored payer, timestamp and amount; all zero if unpaid.
     */
    function getPayment(address payer, address payee, bytes32 invoiceId) external view returns (Payment memory payment) {
        return _payments[payer][payee][invoiceId];
    }
}
