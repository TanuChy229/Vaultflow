// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title VaultFlow
 * @notice Non-upgradeable USDC vault with a per-user ledger, denominated in
 * six-decimal USDC base units. One unit is 0.000001 USDC.
 * @dev Trust model: the initial owner is the user's own wallet. The owner can
 * pause deposits and ledger transfers and change caps, but cannot move users'
 * USDC or freeze vault withdrawals. Ownership changes require two-step acceptance.
 * Only unrelated ERC-20 tokens can be rescued: even directly donated USDC is
 * permanently excluded from owner rescue and is not credited to any ledger.
 * The immutable token must be the intended, standard, non-rebasing USDC contract.
 * Token-level restrictions (including issuer freezes) can still prevent exits;
 * the vault cannot override the token. Balance-delta checks reject inexact
 * deposits, but do not establish that a token can never rebase in the future.
 * There is no receive/fallback function; ordinary native-currency sends revert.
 */
contract VaultFlow is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice An address that must be nonzero was zero.
    error ZeroAddress();
    /// @notice The proposed USDC address has no deployed code.
    error TokenHasNoCode(address token);
    /// @notice Both deposit caps must be nonzero.
    error ZeroCap();
    /// @notice Amounts must be at least minAmount.
    error InvalidAmount();
    /// @notice The recipient is the vault itself or the sending ledger account.
    error InvalidRecipient(address recipient);
    /// @notice The operation would exceed the aggregate deposit cap.
    error TotalCapExceeded();
    /// @notice The operation would exceed the recipient's per-user cap.
    error UserCapExceeded();
    /// @notice The sender's ledger balance cannot cover the requested amount.
    error InsufficientBalance(uint256 available, uint256 requested);
    /// @notice A memo exceeds the maximum UTF-8/raw byte length of 140.
    error MemoTooLong(uint256 length);
    /// @notice The token delivered a different amount than requested.
    error UnexpectedReceivedAmount(uint256 expected, uint256 received);
    /// @notice The vault's token balance decreased during a deposit.
    error TokenBalanceDecreased();
    /// @notice USDC, including donations and surplus, is never rescuable.
    error USDCRescueForbidden();
    /// @notice Ownership cannot be renounced.
    error RenounceDisabled();

    /// @notice Emitted after an exact USDC deposit is credited.
    event Deposited(address indexed user, uint256 amount, uint256 newBalance);
    /// @notice Emitted after a user's USDC withdrawal to a chosen recipient.
    event Withdrawn(address indexed user, address indexed to, uint256 amount);
    /// @notice Emitted for an internal ledger transfer; memo is public data.
    event VaultTransfer(address indexed from, address indexed to, uint256 amount, string memo);
    /// @notice Emitted when the owner updates both deposit caps.
    event CapsUpdated(uint256 newTotalCap, uint256 newUserCap);
    /// @notice Emitted when the owner rescues a non-USDC ERC-20 token.
    event TokenRescued(address indexed token, address indexed to, uint256 amount);

    /// @notice Immutable USDC ERC-20 address supplied at construction, never hardcoded.
    IERC20 public immutable usdc;
    /// @notice User claims in USDC base units, not ERC-20 transferable shares.
    mapping(address => uint256) public balanceOf;
    /// @notice Sum of all user ledger balances, excluding direct donations.
    uint256 public totalDeposits;
    /// @notice Maximum aggregate ledger deposits permitted for new deposits.
    uint256 public totalCap;
    /// @notice Maximum recipient ledger balance for deposits and ledger transfers.
    uint256 public userCap;
    /// @notice Minimum nonzero operation amount, in six-decimal USDC base units.
    uint256 public constant minAmount = 1;

    /**
     * @notice Initializes the owner, immutable token and nonzero deposit caps.
     * @dev A zero initialOwner reverts with OpenZeppelin's OwnableInvalidOwner.
     * @param initialOwner User wallet authorized to manage pause state and caps.
     * @param usdc_ Address of the intended USDC contract, which must have code.
     * @param initialTotalCap Initial aggregate cap in USDC base units.
     * @param initialUserCap Initial per-user cap in USDC base units.
     */
    constructor(address initialOwner, address usdc_, uint256 initialTotalCap, uint256 initialUserCap)
        Ownable(initialOwner)
    {
        if (usdc_ == address(0)) revert ZeroAddress();
        if (usdc_.code.length == 0) revert TokenHasNoCode(usdc_);
        if (initialTotalCap == 0 || initialUserCap == 0) revert ZeroCap();
        usdc = IERC20(usdc_);
        totalCap = initialTotalCap;
        userCap = initialUserCap;
    }

    /**
     * @notice Pulls and credits exactly amount USDC from the caller.
     * @dev Requires prior token approval. Ledger effects precede the transfer;
     * any failed transfer or balance-delta check atomically rolls them back.
     * @param amount USDC base units to deposit, at least minAmount.
     */
    function deposit(uint256 amount) external nonReentrant whenNotPaused {
        if (amount < minAmount) revert InvalidAmount();
        uint256 deposits = totalDeposits;
        uint256 userBalance = balanceOf[msg.sender];
        if (amount > totalCap || deposits > totalCap - amount) revert TotalCapExceeded();
        if (amount > userCap || userBalance > userCap - amount) revert UserCapExceeded();

        uint256 balanceBefore = usdc.balanceOf(address(this));
        uint256 newBalance = userBalance + amount;
        balanceOf[msg.sender] = newBalance;
        totalDeposits = deposits + amount;

        usdc.safeTransferFrom(msg.sender, address(this), amount);
        uint256 balanceAfter = usdc.balanceOf(address(this));
        if (balanceAfter < balanceBefore) revert TokenBalanceDecreased();
        uint256 received = balanceAfter - balanceBefore;
        if (received != amount) revert UnexpectedReceivedAmount(amount, received);
        emit Deposited(msg.sender, amount, newBalance);
    }

    /**
     * @notice Withdraws the caller's USDC to their own wallet, even while paused.
     * @param amount USDC base units to withdraw.
     */
    function withdraw(uint256 amount) external nonReentrant {
        _withdrawTo(msg.sender, amount);
    }

    /**
     * @notice Withdraws the caller's USDC to another address, even while paused.
     * @param to Nonzero recipient other than this vault.
     * @param amount USDC base units to withdraw.
     */
    function withdrawTo(address to, uint256 amount) external nonReentrant {
        _withdrawTo(to, amount);
    }

    /**
     * @notice Moves ledger balance without moving USDC or changing totalDeposits.
     * @dev A lowered totalCap does not block ledger transfers; userCap still applies.
     * @param to Nonzero recipient other than this vault or the caller.
     * @param amount USDC base units to transfer.
     * @param memo Public memo with a maximum length of 140 bytes, not characters.
     */
    function transferInVault(address to, uint256 amount, string calldata memo)
        external
        nonReentrant
        whenNotPaused
    {
        if (to == address(0)) revert ZeroAddress();
        if (to == address(this) || to == msg.sender) revert InvalidRecipient(to);
        if (amount < minAmount) revert InvalidAmount();
        if (bytes(memo).length > 140) revert MemoTooLong(bytes(memo).length);
        uint256 senderBalance = balanceOf[msg.sender];
        if (amount > senderBalance) revert InsufficientBalance(senderBalance, amount);
        uint256 recipientBalance = balanceOf[to];
        if (amount > userCap || recipientBalance > userCap - amount) revert UserCapExceeded();

        balanceOf[msg.sender] = senderBalance - amount;
        balanceOf[to] = recipientBalance + amount;
        emit VaultTransfer(msg.sender, to, amount, memo);
    }

    /// @notice Returns actual USDC held, including uncredited direct donations.
    /// @return assets Actual token balance in USDC base units.
    function totalAssets() public view returns (uint256 assets) {
        return usdc.balanceOf(address(this));
    }

    /// @notice Returns actual assets minus ledger liabilities, saturating at zero.
    /// @dev Zero may mean exact backing or a deficit; compare totalAssets to totalDeposits.
    /// @return surplus Uncredited surplus in USDC base units, never rescuable by the owner.
    function solvencySurplus() external view returns (uint256 surplus) {
        uint256 assets = totalAssets();
        return assets > totalDeposits ? assets - totalDeposits : 0;
    }

    /// @notice Pauses deposits and ledger transfers only; withdrawals remain available.
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Resumes deposits and ledger transfers.
    function unpause() external onlyOwner {
        _unpause();
    }

    /**
     * @notice Sets nonzero caps without modifying existing ledger claims.
     * @dev Caps may be lowered below current balances; withdrawals are unaffected.
     * @param newTotalCap New aggregate deposit cap in USDC base units.
     * @param newUserCap New per-user deposit/recipient cap in USDC base units.
     */
    function setCaps(uint256 newTotalCap, uint256 newUserCap) external onlyOwner {
        if (newTotalCap == 0 || newUserCap == 0) revert ZeroCap();
        totalCap = newTotalCap;
        userCap = newUserCap;
        emit CapsUpdated(newTotalCap, newUserCap);
    }

    /**
     * @notice Rescues unrelated ERC-20 tokens only; USDC can never be rescued.
     * @dev Direct USDC donations and surplus are also permanently excluded.
     * This function does not touch the USDC ledger and is available while paused.
     * @param token Non-USDC ERC-20 contract.
     * @param to Nonzero address receiving rescued tokens.
     * @param amount Nonzero token amount in that token's base units.
     */
    function rescueToken(address token, address to, uint256 amount) external onlyOwner nonReentrant {
        if (token == address(usdc)) revert USDCRescueForbidden();
        if (token == address(0) || to == address(0)) revert ZeroAddress();
        if (amount < minAmount) revert InvalidAmount();
        IERC20(token).safeTransfer(to, amount);
        emit TokenRescued(token, to, amount);
    }

    /// @notice Always reverts for the owner, preventing orphaned administration.
    function renounceOwnership() public override onlyOwner {
        revert RenounceDisabled();
    }

    /**
     * @dev Shared withdrawal implementation; external entry points hold the guard.
     * Debits claims before transferring tokens. Transfer failure rolls back all effects.
     * @param to Nonzero recipient other than this vault.
     * @param amount Nonzero USDC amount covered by the caller's ledger balance.
     */
    function _withdrawTo(address to, uint256 amount) private {
        if (to == address(0)) revert ZeroAddress();
        if (to == address(this)) revert InvalidRecipient(to);
        if (amount < minAmount) revert InvalidAmount();
        uint256 userBalance = balanceOf[msg.sender];
        if (amount > userBalance) revert InsufficientBalance(userBalance, amount);

        balanceOf[msg.sender] = userBalance - amount;
        totalDeposits -= amount;
        usdc.safeTransfer(to, amount);
        emit Withdrawn(msg.sender, to, amount);
    }
}
