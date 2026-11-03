import { parseAbi } from 'viem'

/** Public interface of VaultFlowPay (contracts/VaultFlowPay.sol). Full ABI: contracts/abi/VaultFlowPay.abi.json. */
export const vaultFlowPayAbi = parseAbi([
  'function usdc() view returns (address)',
  'function pay(address to, uint256 amount, bytes32 invoiceId, string memo)',
  'function isPaid(address payer, address payee, bytes32 invoiceId) view returns (bool)',
  'function getPayment(address payer, address payee, bytes32 invoiceId) view returns ((address payer, uint64 paidAt, uint96 amount))',
  'event PaymentMade(address indexed payer, address indexed payee, uint256 amount, bytes32 indexed invoiceId, string memo)',
  'error ZeroAddress()',
  'error TokenHasNoCode(address token)',
  'error InvalidDecimals(uint8 decimals)',
  'error InvalidRecipient(address recipient)',
  'error InvalidAmount(uint256 amount, uint256 maximum)',
  'error MemoTooLong(uint256 length)',
  'error InvoiceAlreadyPaid(address payer, address payee, bytes32 invoiceId)',
  'error UnexpectedReceivedAmount(uint256 expected, uint256 received)',
])

export const MAX_PAY_MEMO_BYTES = 140
