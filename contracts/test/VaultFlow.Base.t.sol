// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {VaultFlow} from "../VaultFlow.sol";

/// @dev Simple 6-decimal ERC-20 used as USDC.
contract MockERC20 {
    string public name;
    string public symbol;
    uint8 public immutable decimals;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor(string memory n, string memory s, uint8 d) {
        name = n;
        symbol = s;
        decimals = d;
    }

    function mint(address to, uint256 amt) external {
        totalSupply += amt;
        balanceOf[to] += amt;
        emit Transfer(address(0), to, amt);
    }

    function approve(address spender, uint256 amt) external returns (bool) {
        allowance[msg.sender][spender] = amt;
        emit Approval(msg.sender, spender, amt);
        return true;
    }

    function transfer(address to, uint256 amt) external returns (bool) {
        _transfer(msg.sender, to, amt);
        return true;
    }

    function transferFrom(address from, address to, uint256 amt) external returns (bool) {
        uint256 a = allowance[from][msg.sender];
        require(a >= amt, "allowance");
        if (a != type(uint256).max) allowance[from][msg.sender] = a - amt;
        _transfer(from, to, amt);
        return true;
    }

    function _transfer(address from, address to, uint256 amt) internal virtual {
        require(balanceOf[from] >= amt, "balance");
        balanceOf[from] -= amt;
        balanceOf[to] += amt;
        emit Transfer(from, to, amt);
    }
}

/// @dev Takes a 1% fee on every transfer, so recipients receive less than requested.
contract FeeOnTransferToken is MockERC20 {
    address public constant FEE_SINK = address(0xFEE);

    constructor() MockERC20("Fee USDC", "fUSDC", 6) {}

    function _transfer(address from, address to, uint256 amt) internal override {
        require(balanceOf[from] >= amt, "balance");
        uint256 fee = amt / 100;
        balanceOf[from] -= amt;
        balanceOf[to] += amt - fee;
        balanceOf[FEE_SINK] += fee;
        emit Transfer(from, to, amt - fee);
    }
}

/// @dev After crediting the recipient, removes amt+1 from it: recipient balance ends lower than before.
contract DrainingToken is MockERC20 {
    bool public drain;

    constructor() MockERC20("Drain USDC", "dUSDC", 6) {}

    function setDrain(bool d) external {
        drain = d;
    }

    function _transfer(address from, address to, uint256 amt) internal override {
        super._transfer(from, to, amt);
        if (drain) balanceOf[to] -= amt + 1;
    }
}

/// @dev On the first transfer after being armed, calls back into `target` with `data` (msg.sender = this token).
contract ReentrantToken is MockERC20 {
    address public target;
    bytes public data;
    bool public armed;
    bool public attempted;
    bool public lastOk;
    bytes public lastRet;

    constructor() MockERC20("Reentrant USDC", "rUSDC", 6) {}

    function arm(address t, bytes calldata d) external {
        target = t;
        data = d;
        armed = true;
        attempted = false;
    }

    function _transfer(address from, address to, uint256 amt) internal override {
        super._transfer(from, to, amt);
        if (armed) {
            armed = false;
            attempted = true;
            (lastOk, lastRet) = target.call(data);
        }
    }
}

abstract contract VaultFlowTestBase is Test {
    VaultFlow internal vault;
    MockERC20 internal usdc;

    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");

    uint256 internal constant TOTAL_CAP = 1_000_000e6;
    uint256 internal constant USER_CAP = 100_000e6;
    uint256 internal constant FUNDS = 500_000e6;

    function setUp() public virtual {
        usdc = new MockERC20("USD Coin", "USDC", 6);
        vault = new VaultFlow(owner, address(usdc), TOTAL_CAP, USER_CAP);
        usdc.mint(alice, FUNDS);
        usdc.mint(bob, FUNDS);
        usdc.mint(carol, FUNDS);
    }

    function _deposit(address user, uint256 amt) internal {
        vm.startPrank(user);
        usdc.approve(address(vault), amt);
        vault.deposit(amt);
        vm.stopPrank();
    }

    function _memo(uint256 len) internal pure returns (string memory) {
        return string(new bytes(len));
    }
}
