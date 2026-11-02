import { parseAbi } from 'viem'

/** Human-readable ABI for contracts/VaultFlow.sol (functions, events, errors the UI touches). */
export const vaultFlowAbi = parseAbi([
  'function usdc() view returns (address)',
  'function owner() view returns (address)',
  'function paused() view returns (bool)',
  'function balanceOf(address) view returns (uint256)',
  'function totalDeposits() view returns (uint256)',
  'function totalCap() view returns (uint256)',
  'function userCap() view returns (uint256)',
  'function totalAssets() view returns (uint256)',
  'function deposit(uint256 amount)',
  'function withdraw(uint256 amount)',
  'function withdrawTo(address to, uint256 amount)',
  'function transferInVault(address to, uint256 amount, string memo)',
  'event Deposited(address indexed user, uint256 amount, uint256 newBalance)',
  'event Withdrawn(address indexed user, address indexed to, uint256 amount)',
  'event VaultTransfer(address indexed from, address indexed to, uint256 amount, string memo)',
  'error ZeroAddress()',
  'error InvalidAmount()',
  'error InvalidRecipient(address recipient)',
  'error TotalCapExceeded()',
  'error UserCapExceeded()',
  'error InsufficientBalance(uint256 available, uint256 requested)',
  'error MemoTooLong(uint256 length)',
  'error UnexpectedReceivedAmount(uint256 expected, uint256 received)',
  'error TokenBalanceDecreased()',
  'error EnforcedPause()',
]) 

export const MAX_MEMO_BYTES = 140
