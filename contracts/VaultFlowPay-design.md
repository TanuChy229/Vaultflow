# VaultFlowPay: Design Doc

## Metadata

| Field | Value |
| --- | --- |
| Status | Draft, awaiting your confirmation |
| Target chain | Arc Mainnet (chain ID 5042). Arc Testnet (5042002) for pre-mainnet testing |
| Language / toolchain | Solidity 0.8.28 (the project's locked compiler), Foundry, OpenZeppelin Contracts 5.6.1 |
| Deployer | You, from your own wallet. Arc Studio prepares the code, tests and scripts but cannot deploy to mainnet |
| Independent audit | **Not done.** Do not describe this contract as audited until one is completed |

Review tracker: [ ] Design (you), [ ] Security (independent auditor, your step), [ ] Ops (you).

## Action Items (living)

_Empty. Filled after your review._

## Goals / Non-Goals

**Goals**
- Pay any address in USDC in one transaction, tagged with an invoice ID and a short memo.
- Emit an onchain receipt (event) for every payment so merchants and apps can verify it from real chain data.
- Pass funds straight from payer to recipient. The contract never holds, escrows or custodies USDC.
- Refuse to pay the same invoice twice.
- Have no owner, no pause and no upgrade path, so nobody can change or interfere with it after deployment.

**Non-Goals**
- No fees, splits, batch payments, refunds, escrow, subscriptions or permit-based payments in v1.
- No support for any token other than the single USDC address fixed at deployment.
- No admin rescue of mistakenly sent tokens (there is no admin).

## Requirements

**Functional**
1. `pay(to, amount, invoiceId, memo)` moves `amount` USDC from the caller to `to` and emits `PaymentMade`.
2. A non-zero `invoiceId` can be paid at most once per (payer, recipient) pair. A different payer may pay the same invoice ID, so recipients verify receipt payer and amount. `invoiceId == 0` means "no invoice": the payment is allowed, recorded only as an event, and not de-duplicated.
3. A payment record for each non-zero invoice is readable onchain (payer, recipient, amount, time).

**Security (each is a testable assertion)**
- S1. After any call, the contract's USDC balance is unchanged (it never holds USDC).
- S2. The recipient's balance increases by exactly `amount`, or the call reverts.
- S3. Only the caller's own USDC can move, and only up to the allowance they granted this contract.
- S4. A second payment to the same `(to, invoiceId)` with non-zero `invoiceId` always reverts.
- S5. No function can be called by a privileged address; there are none.
- S6. Native currency sent to the contract reverts.

## Terminology & Actors

| Term | Meaning |
| --- | --- |
| Invoice ID | A 32-byte identifier chosen by the merchant. Merchants should use random IDs, not guessable ones |
| Memo | Free text, max 140 bytes, public onchain |

| Actor | Onchain/offchain | Trust | Can do |
| --- | --- | --- | --- |
| Payer | Onchain wallet | Untrusted | Approve USDC to the contract and call `pay` |
| Recipient / merchant | Onchain address | Untrusted | Receive USDC; read records |
| Anyone | Onchain | Untrusted | Read records; pay any recipient (including with someone else's invoice ID, see threat T3) |
| USDC token | External contract | Trusted for correctness, not for availability | Executes transfers, may blocklist addresses |
| Deployer | Your wallet | One-time | Deploys once. Holds **no** role afterwards |

## Language / Runtime

Solidity 0.8.28 with checked arithmetic, EVM target Cancun (the project setting). Arc targets a newer baseline, so this is compatible. Uses OpenZeppelin `SafeERC20` and `ReentrancyGuard`. No `unchecked` blocks, no assembly, no `delegatecall`, no `selfdestruct`.

## Transaction & Execution Model

`pay` is atomic: either the transfer, the record and the event all happen, or the call reverts. The only external calls are to the USDC token (`balanceOf`, `safeTransferFrom`). State is written **before** the transfer (checks-effects-interactions) and `nonReentrant` guards the function as defense in depth.

## Chain Standards & Interfaces

- ERC-20 (USDC). Arc's USDC has an ERC-20 interface (6 decimals) and a native interface (18 decimals) over the same funds. This contract uses **only the ERC-20 interface** at the official address `0x3600000000000000000000000000000000000000`, which is passed to the constructor.
- Arc blocklist: a transfer to or from a blocklisted address reverts, and the whole payment reverts with it. This is expected behavior.

## Architecture Overview

```mermaid
sequenceDiagram
    participant P as Payer wallet
    participant C as VaultFlowPay
    participant U as USDC (0x3600...)
    participant R as Recipient
    P->>U: approve(VaultFlowPay, amount)
    P->>C: pay(R, amount, invoiceId, memo)
    C->>C: checks, record invoice, emit PaymentMade
    C->>U: transferFrom(P, R, amount)
    U-->>R: amount USDC
    C->>C: confirm recipient balance rose by amount
```

**Flow of funds**

| Step | Who moves what | Invariant |
| --- | --- | --- |
| 1. Approve | Payer grants allowance to the contract | Allowance is the payer's choice; exact-amount approvals recommended |
| 2. Pay | USDC moves directly Payer to Recipient | Contract balance unchanged (S1); recipient gains exactly `amount` (S2) |

Resting-state invariant: **the contract holds zero USDC.** Any tokens or native currency sent to it by mistake are unrecoverable (see Trade-offs).

Dependencies: the USDC contract at the configured address. No oracles, no other contracts, no offchain services.

## Contract Design

**Roles:** none. There is no owner, admin, pauser or rescuer.

**Storage**

| Variable | Type | Notes |
| --- | --- | --- |
| `usdc` | `IERC20 immutable` | Set once in the constructor |
| `_payments` | `mapping(address payee => mapping(bytes32 invoiceId => Payment))` | Written only when `invoiceId != 0` |

`struct Payment { address payer; uint64 paidAt; uint96 amount; }` (two slots; `paidAt == 0` means unpaid). `amount` must fit in `uint96`, which is far above any realistic USDC amount; larger values revert.

**Constructor:** `constructor(address usdc_)`. Reverts if `usdc_` is zero, has no code, or `decimals() != 6`. These are the only deploy-time parameters.

**Write functions**

| Function | Caller | State mutated | Events | Reverts |
| --- | --- | --- | --- | --- |
| `pay(address to, uint256 amount, bytes32 invoiceId, string calldata memo)` | Anyone | `_payments[msg.sender][to][invoiceId]` if `invoiceId != 0` | `PaymentMade` | `ZeroAddress` (to is zero), `InvalidRecipient` (to is this contract or the caller), `InvalidAmount(amount, maximum)` (zero or above `uint96` max), `MemoTooLong` (over 140 bytes), `InvoiceAlreadyPaid`, `UnexpectedReceivedAmount` (recipient balance did not rise by `amount`), token errors (insufficient balance or allowance, blocklisted party) |

Pseudocode:

```
pay(to, amount, invoiceId, memo):               // nonReentrant
  require to != 0, to != this, to != msg.sender
  require 0 < amount <= type(uint96).max
  require bytes(memo).length <= 140
  if invoiceId != 0:
     require _payments[to][invoiceId].paidAt == 0
     _payments[to][invoiceId] = Payment(msg.sender, now, amount)     // effect before interaction
  before = usdc.balanceOf(to)
  usdc.safeTransferFrom(msg.sender, to, amount)
  require usdc.balanceOf(to) - before == amount
  emit PaymentMade(msg.sender, to, amount, invoiceId, memo)
```

**Read functions:** `usdc()`, `getPayment(address payer, address payee, bytes32 invoiceId) returns (Payment)`, `isPaid(address payer, address payee, bytes32 invoiceId) returns (bool)`.

**Events:** `PaymentMade(address indexed payer, address indexed payee, uint256 amount, bytes32 indexed invoiceId, string memo)`. All three lookups (by payer, payee, invoice) are indexed, so apps can build history from logs.

**No receive or fallback:** native currency sent to the contract reverts (S6).

## Deployment & Initialization

- Constructor takes one argument: the official Arc USDC address. Decimals (6) are verified onchain inside the constructor and again before you deploy.
- You deploy from your own wallet with one transaction. After deployment the deployer has no powers. The key you deploy with does not need to be kept secret-guarded for contract control, only for its own funds.
- Gas is paid in USDC. Estimated cost will be measured with Foundry and reported before you deploy.
- Deterministic addressing is not needed (single chain).

## Upgradeability

None. The contract is immutable. **Migration story:** if a change is ever needed, deploy a new contract at a new address and point your app at it. Old receipts stay readable at the old address. Merchants and payers must re-approve the new contract.

## Security Considerations

| Vulnerability | Applicable? | Mitigation |
| --- | --- | --- |
| Reentrancy | Yes, one external call site (USDC) | State written before the call; `nonReentrant` |
| Access control | N/A | There are no privileged functions to protect |
| Integer overflow/underflow | Checked (0.8.28) | No `unchecked`. `uint96` bound checked explicitly |
| Unchecked external call / return | Yes | `SafeERC20.safeTransferFrom` |
| Fee-on-transfer / rebasing | Possible if the token were different | Recipient balance-delta check (S2) |
| Signature replay | N/A | No signatures |
| Front-running / MEV | Yes, invoice IDs (see T3) | IDs keyed per (payer, recipient), so an outsider cannot consume another payer's invoice (resolves audit finding on invoice griefing) |
| Flash loans / oracles | N/A | No prices or oracles |
| Denial of service | Limited | No loops, no unbounded storage reads; one griefing vector (T3) |
| Delegatecall / proxy | N/A | None used |
| Timestamp dependence | Informational | `paidAt` is for display only, not for logic |
| Approval persistence | Yes | Frontend requests exact-amount approvals only |
| Centralization | None | No admin at all |

## Trust Model & Threat Analysis

| Actor / threat | Worst case | Mitigation | Detection |
| --- | --- | --- | --- |
| Deployer key compromised after deploy | Nothing; no privileges | By design | N/A |
| T1. Payer approves too much | Contract could only ever pull from them to the recipient they sign for in a call they make | Contract can only move funds inside a `pay` call that the payer sends; exact approvals in the UI | Allowance reads |
| T2. USDC issuer blocklists a party | That payment reverts | Cannot be fixed by this contract; funds never held so none are stranded | Failed tx |
| T3. Invoice-ID griefing: someone sees an unpaid invoice ID and pays it first | Mitigated by design: receipts are keyed by payer, so the attacker's payment records only against the attacker and the real payer's transaction still succeeds | Keyed per (payer, recipient, invoiceId). Remaining caveat: a different payer may pay the same invoice ID, so merchants must verify `getPayment(payer, ...)` amount and payer | `PaymentMade` event shows payer and amount |
| T4. Mistaken transfers of tokens or native currency to the contract | Permanently stuck | No receive function for native. Warn in the UI | N/A |

## Emergency Response & Circuit Breakers

There is no pause and no rescue, by your choice. Consequence: if USDC itself malfunctions, this contract cannot stop it. Since the contract never holds funds, the exposure is limited to payments in flight. The incident response is operational: stop showing the pay button in your app and deploy a replacement if needed.

## Failure Scenarios

- **Transfer reverts (insufficient balance/allowance, blocklisted):** the whole call reverts, including the invoice record, so the invoice stays payable.
- **Token charges a fee:** recipient delta check fails and the call reverts.
- **Recipient is a contract that rejects USDC:** USDC is an ERC-20 transfer, so recipient code is not called; it cannot block payment.
- **Same payer double-clicks:** the second transaction reverts with `InvoiceAlreadyPaid` (for non-zero invoice IDs).

## Priorities & Tradeoffs

| Decision | Tradeoff | Rationale / rejected alternatives |
| --- | --- | --- |
| No owner, pause or rescue | Cannot react to a token incident or recover stuck tokens | Matches your choice; contract holds no funds; smallest possible attack surface. Rejected: owner with pause |
| Invoice uniqueness per `(payer, payee, invoiceId)` | Two different payers can each pay the same invoice ID (merchant checks receipts); the same payer cannot pay it twice | Chosen by the owner after review. Rejected: global IDs and per-recipient IDs (an outsider could pay first and block the real payer) and recipient-signed invoices (strongest, but adds a signing step and more code to review) |
| `invoiceId == 0` allowed | Zero-ID payments are not de-duplicated | Lets plain payments with a memo work. Assumption to confirm |
| Store payer, time and amount | About one extra storage write of gas | Merchants verify payment onchain without scanning logs |
| Balance-delta check | A small extra read | Defends against fee-on-transfer tokens even though USDC is not one |

## Testing Strategy

- Foundry unit tests: success, every revert, events, invoice reuse, zero-ID behavior, memo boundary (140 and 141 bytes), self-pay, contract-as-recipient, native send reverts.
- Failure mocks: transfer returns false, reverts, blocklisted payer or recipient, fee-on-transfer token, reentrant token.
- Fuzz: amounts and memo sizes; property that the contract balance never changes.
- Invariant: contract USDC balance always zero.
- Static analysis: Slither. Two independent automated reviews before you deploy.
- Run on Arc Testnet first, then fork/integration tests. Full suite: `forge test`.
- **An independent professional audit is still recommended before mainnet and is your step.**

## Third-party libraries

| Library | Version | Already a dependency? | Why | Reviewed? |
| --- | --- | --- | --- | --- |
| OpenZeppelin Contracts (`SafeERC20`, `ReentrancyGuard`, `IERC20Metadata`) | 5.6.1 | Yes | Widely used and audited | Audited upstream; not re-audited here |

## Monitoring & Alerting

| Signal | Use |
| --- | --- |
| `PaymentMade` | Payment history and receipts in the app |
| Reverts on `pay` | Show a clear error in the app |

## Cross-Functional Stakeholders

You (owner of the decision and the deployment), and an independent auditor (security sign-off).

## Common Patterns / Worked Example

Pay merchant `M` 25 USDC for invoice `0xabc...`:
1. Payer approves 25 USDC (`25000000`) to the contract.
2. Payer calls `pay(M, 25000000, 0xabc..., "Order 1042")`.
3. USDC moves payer to `M`. The contract records the invoice and emits `PaymentMade`.
4. A second call with the same `M` and `0xabc...` reverts with `InvoiceAlreadyPaid`.
