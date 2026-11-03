// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @dev Self-contained mocks for VaultFlowPay tests. Names are prefixed `Pay`
/// to avoid clashing with the mocks in the VaultFlow.* test files.

interface IPayLike {
    function pay(address to, uint256 amount, bytes32 invoiceId, string calldata memo) external;
}

/// @dev Minimal ERC-20 with configurable decimals. String reverts for easy matching.
contract PayToken {
    string public name = "Mock USDC";
    string public symbol = "mUSDC";
    uint8 public immutable decimals;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor(uint8 decimals_) {
        decimals = decimals_;
    }

    function mint(address to, uint256 amount) external {
        totalSupply += amount;
        balanceOf[to] += amount;
        emit Transfer(address(0), to, amount);
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        _move(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) public virtual returns (bool) {
        _spend(from, amount);
        _move(from, to, amount);
        return true;
    }

    function _spend(address from, uint256 amount) internal {
        uint256 allowed = allowance[from][msg.sender];
        require(allowed >= amount, "PayToken: allowance");
        if (allowed != type(uint256).max) allowance[from][msg.sender] = allowed - amount;
    }

    function _move(address from, address to, uint256 amount) internal {
        require(balanceOf[from] >= amount, "PayToken: balance");
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
    }
}

/// @dev Burns 1 base unit from the recipient on every transferFrom (fee-on-transfer).
contract PayFeeToken is PayToken {
    constructor() PayToken(6) {}

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        _spend(from, amount);
        _move(from, to, amount);
        if (amount > 0) {
            balanceOf[to] -= 1;
            totalSupply -= 1;
        }
        return true;
    }

    function setBalance(address who, uint256 amount) external {
        balanceOf[who] = amount;
    }
}

/// @dev Mis-crediting token. mode 1: recipient is credited amount + 1.
/// mode 2: payer is debited, recipient is DEBITED 1 (balance decreases) and not credited.
contract PayOddToken is PayToken {
    uint8 public mode;

    constructor(uint8 mode_) PayToken(6) {
        mode = mode_;
    }

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        _spend(from, amount);
        require(balanceOf[from] >= amount, "PayToken: balance");
        balanceOf[from] -= amount;
        if (mode == 1) {
            balanceOf[to] += amount + 1;
            totalSupply += 1;
        } else {
            balanceOf[to] -= 1; // reverts (panic) if recipient has no balance
            totalSupply -= amount + 1;
        }
        return true;
    }
}

/// @dev Like USDC: transferFrom reverts if spender, sender or recipient is blocklisted.
contract PayBlocklistToken is PayToken {
    mapping(address => bool) public blocked;

    constructor() PayToken(6) {}

    function setBlocked(address who, bool value) external {
        blocked[who] = value;
    }

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        require(!blocked[msg.sender], "Blocklistable: spender is blocklisted");
        require(!blocked[from], "Blocklistable: sender is blocklisted");
        require(!blocked[to], "Blocklistable: recipient is blocklisted");
        _spend(from, amount);
        _move(from, to, amount);
        return true;
    }
}

/// @dev transferFrom returns false (moves nothing) while `failing` is true.
contract PayFalseToken is PayToken {
    bool public failing = true;

    constructor() PayToken(6) {}

    function setFailing(bool value) external {
        failing = value;
    }

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        if (failing) return false;
        _spend(from, amount);
        _move(from, to, amount);
        return true;
    }
}

/// @dev During transferFrom, calls pay() again on `target` (as the token).
/// If `bubble`, the inner failure reverts the outer transfer; otherwise it is recorded.
contract PayReentrantToken is PayToken {
    address public target;
    address public reenterTo;
    bool public armed;
    bool public bubble;
    bool public attempted;
    bool public lastOk;
    bytes public lastRevert;

    constructor() PayToken(6) {}

    function arm(address target_, address reenterTo_, bool bubble_) external {
        target = target_;
        reenterTo = reenterTo_;
        bubble = bubble_;
        armed = true;
        attempted = false;
    }

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        if (armed) {
            armed = false;
            attempted = true;
            (bool ok, bytes memory ret) =
                target.call(abi.encodeCall(IPayLike.pay, (reenterTo, 1, bytes32(0), "")));
            lastOk = ok;
            lastRevert = ret;
            if (!ok && bubble) {
                assembly ("memory-safe") {
                    revert(add(ret, 0x20), mload(ret))
                }
            }
        }
        _spend(from, amount);
        _move(from, to, amount);
        return true;
    }
}

/// @dev ERC-777-style token: after a transfer, calls onTokenReceived() on a contract recipient
/// and reverts if that hook reverts.
contract PayHookToken is PayToken {
    constructor() PayToken(6) {}

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        _spend(from, amount);
        _move(from, to, amount);
        if (to.code.length > 0) {
            (bool ok, bytes memory ret) = to.call(abi.encodeWithSignature("onTokenReceived()"));
            if (!ok) {
                assembly ("memory-safe") {
                    revert(add(ret, 0x20), mload(ret))
                }
            }
        }
        return true;
    }
}

/// @dev Recipient whose hook tries to re-enter pay() as the recipient.
contract PayReentrantRecipient {
    IPayLike public immutable payContract;
    address public other;
    bool public bubble;
    bool public attempted;
    bytes public lastRevert;

    constructor(address payContract_, address other_, bool bubble_) {
        payContract = IPayLike(payContract_);
        other = other_;
        bubble = bubble_;
    }

    function onTokenReceived() external {
        attempted = true;
        try payContract.pay(other, 1, bytes32(0), "") {}
        catch (bytes memory reason) {
            lastRevert = reason;
            if (bubble) {
                assembly ("memory-safe") {
                    revert(add(reason, 0x20), mload(reason))
                }
            }
        }
    }
}

/// @dev Force-feeds native currency to a target via selfdestruct.
contract PayForceSender {
    constructor(address payable target) payable {
        selfdestruct(target);
    }
}
