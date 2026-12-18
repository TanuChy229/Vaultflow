# VaultFlow

> Built with Arc Studio - money-powered apps in minutes

Project memory for future agents and humans.

## What This App Does

VaultFlow is a USDC wallet and vault on Arc. Users connect a wallet to send and receive USDC, deposit into and withdraw from the VaultFlow smart contract, send to other vault users, and see live balances and history read from the blockchain. A network switch toggles between Arc Mainnet and Arc Testnet.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS (Arc Light, consumer glass)
- Web3: wagmi v2, viem v2, ConnectKit (injected wallets)
- Contracts: Solidity 0.8.28 + Foundry. Source `contracts/VaultFlow.sol`, tests `contracts/test/VaultFlow.*.t.sol`, deploy script `contracts/script/DeployVaultFlow.s.sol`
- Chains: Arc Mainnet (5042), Arc Testnet (5042002). Chain facts come from `src/onchain-facts.ts`
- Token: USDC ERC-20 view, 6 decimals, from `getUsdc(chainId)`. Native gas is the same USDC pool (18 decimals): never show both as separate balances

## Deployments

| Network | Address | Owner | Notes |
| --- | --- | --- | --- |
| Arc Testnet (5042002) | `0x17760ab55cfa205901c64bba272ab92c50227cab` | Arc Studio platform deployer (testnet only, not user-controlled) | Deploy block 70028175. Caps: 100,000 total / 10,000 per account USDC. Source verified on the explorer. |
| Arc Mainnet (5042) | **Not deployed** | n/a | The user deploys from their own wallet. See `docs/mainnet-deployment.md`. |

The testnet owner is a shared platform wallet. For anything the user must administer (pause, caps), they redeploy with their own wallet as `VAULTFLOW_OWNER`.

## Design system

Current look: midnight-navy canvas with neon accents (electric blue, cyan, emerald, violet, orange-red), dark glass for surfaces on the canvas and near-opaque light cards for forms and lists. Home shows the balance card, four action cards (2x2) that open the real Send, Receive, Deposit and Withdraw forms in a bottom sheet (`ActionSheet`), recent activity and a brand footer banner.


Brand: navy (`--navy-800` #0b2447) and cyan (`--cyan-500` #06b6d4), Space Grotesk + DM Sans. Action gradients live in `src/components/ui.ts` (send blue, receive teal, deposit violet, withdraw amber-orange, locked grey). Deposit and Withdraw are truly disabled (`actionLocks` in `ActionBar.tsx`) until the vault passes the onchain check. Navigation is state-based (`BottomNav`: Home, Activity, Profile, Settings). The Studio watermark in `main.tsx` is lifted above the bottom nav.

## Key Files

- `src/App.tsx` - composition root (tabs: Send, Receive, Deposit, Withdraw; activity; contract card)
- `src/vaultflow/network.tsx` - per-network config and network selection. Addresses come from env, never code
- `src/vaultflow/abi.ts` - ABI used by the UI
- `src/vaultflow/logs.ts` - log filters and decoding for history (ERC-20 and Arc system emitter, deduplicated)
- `src/hooks/` - `useVaultData` (live reads), `useTxFlow` (tx lifecycle), `useActivity` (history), `useWalletGuard`
- `src/components/` - UI per view
- `docs/mainnet-deployment.md` - mainnet facts, checklist, commands

## Environment (public values only, VITE_ prefix)

- `VITE_VAULTFLOW_ADDRESS_5042002`, `VITE_VAULTFLOW_DEPLOY_BLOCK_5042002` - testnet vault
- `VITE_VAULTFLOW_ADDRESS_5042`, `VITE_VAULTFLOW_DEPLOY_BLOCK_5042` - mainnet vault (unset until deployed)
- `VITE_VAULTFLOW_MAINNET_ENABLED` - must stay `false` until the mainnet contract has had an independent audit. It only gates deposits and vault sends. Withdrawals work whenever an address is configured.

## Decisions

- Deposits approve the exact amount, never unlimited.
- Withdrawals are never pausable in the contract; the owner cannot move or freeze user funds.
- History scans backwards from the chain head, never from block 0, and stops at the deploy block. Arc emits USDC `Transfer` logs from both the ERC-20 contract (6 decimals) and a system emitter (18 decimals); the app dedupes them.
- Mainnet is never deployed by Arc Studio. No private keys or secrets are read by the app.

## Balance reading (decisions)

- Wallet balances use `useWalletBalances`: `eth_getBalance` (18 decimals) and ERC-20 `balanceOf` (6 decimals) as separate queries with retries. They are the same funds on Arc, so they are shown side by side and only the ERC-20 view is summed with the vault deposit.
- A balance shows a number only after a successful query. Loading shows a skeleton and failure shows an error. Zero reads `0.00` only when the query succeeded with zero.
- History scanning runs sequentially, starts after balances, and backs off on rate limits, because the public RPC rate-limits bursts and that previously starved balance reads.

## Transaction history (decisions)

- Source: Arc RPC `eth_getLogs` on the EIP-7708 system emitter `0xffff...fffe`, queried twice (wallet as sender, wallet as recipient). It covers native sends and ERC-20 transfers in one stream, so nothing is double counted. Each hit's receipt is checked for the USDC contract's own Transfer log to label the transfer ERC-20 (6 decimals) or native (18 decimals).
- Measured limits of `https://rpc.mainnet.arc.io`: a span of 10,000 blocks works, 10,001 returns "requested range too large"; about six back-to-back requests trigger HTTP 429. Blocks are about 0.5 s apart, so 10,000 blocks is roughly 80 minutes.
- Engine (`src/history/`): one shared scheduler (serial, 300 ms gap), exponential backoff with jitter and 5 retries on 429/network errors, span halving on range errors, single-flight hook, cache of scanned range and items in localStorage with a 32-block overlap rescan on every refresh. Auto-polling stops after 4 consecutive failures until the user presses Refresh.
- Wallet history never depends on the vault. Vault activity has its own section and shows "Vault not deployed" when there is no contract.
- The explorer API (`explorer.arc.io/api/v2`) is behind a Cloudflare challenge for programmatic requests, so it is not used. Third-party indexers listed in the Arc docs need API keys and are not integrated.
- Failed transactions emit no logs, so they only appear for the session that sent them.

## To Run

```bash
bun install
bun run dev
bun run check            # lint + typecheck
bun run contracts:test   # forge tests
```

## Share links

- `src/lib/share.ts` ships `getShareBase`, `buildShareLink` and `installShareSync`; import them, never rewrite them. Keep the `installShareSync()` call in `src/main.tsx`.
- Payment links use the query names `to` and `amount` (public data only). Never put a secret in a URL path or query.
- Build every link a user copies with `buildShareLink()`.

## Arc Mainnet vault (deployed by the owner via Remix)
- VaultFlow vault: 0xD60d8f0f451966276063Cb9a2B23c07BF6A8b59A (chain 5042), deploy tx 0xfafbe74d068c9ade6de3d5db5887408feb10a285e5de89029f39f919c0a0d319, block 29342009.
- Owner 0x881A83963Fb1987759B338048FE221E2db896584, caps 10,000 USDC total / 1,000 USDC per user, USDC 0x3600...0000.
- Compiled with solc 0.8.34, optimizer off (Remix). Executable code equals contracts/VaultFlow.sol (accepted in src/vaultflow/known-builds.ts). Tests ran on the 0.8.28 optimized build.
- Not independently audited. VITE_VAULTFLOW_MAINNET_ENABLED=true (set at the owner's explicit request on 2026-11-03; contract still unaudited).
- Mainnet explorer source verification could not be checked automatically (Cloudflare); confirm on the explorer page.
- VaultFlowPay (payment contract) is only deployed on Arc Testnet: 0xed9b484ffacbaedcdce549f93e1deec0658f9424.

## Morpho external vault
- UI: src/components/MorphoSection.tsx (card) and MorphoPanel.tsx (deposit/withdraw sheet); logic in src/morpho/. Uses @morpho-org/morpho-sdk.
- Mainnet only (Morpho API does not index Arc testnet). Vault list from api.morpho.org; user must pick a vault, no default.
- Exact-amount approvals replace the SDK's unlimited ones. Fork test: scripts/test-morpho-fork.ts (with morpho-fork-prep.ts, mock USDC inside the fork only).

## Theme
- Tokens live in src/index.css under :root[data-theme='dark'|'light']; useTheme (src/hooks/useTheme.tsx) owns the choice (localStorage `vaultflow:theme`, default follows the system). Never hardcode white/dark colors in components; use var(--surface|--line|--ink|--muted|--accent...).
- ConnectKit and Sonner follow the theme through ThemedProviders.

## Circle ecosystem upgrade
- Overview shows one compact Circle shortcut row (src/components/CircleShortcuts.tsx); no Circle cards on the dashboard.
- Navigation: 8 sections (src/components/navItems.ts); BottomNav (mobile, More menu) and SideNav (lg+). Pages live in src/pages.
- src/circle/: kit.ts (App Kit singleton, chain registry, wallet adapter helpers), CctpTransfer.tsx (CCTP V2 bridge), UnifiedBalance.tsx (Gateway), WalletsPanel.tsx + server/index.ts (Circle developer-controlled wallets; server holds credentials), CircleInfo.tsx (contracts, paymaster, CPN, console), EcosystemOverview.tsx.
- Treasury total = wallet USDC + VaultFlow vault + selected Morpho position. Gateway balance is shown separately.
- CCTP and Gateway need no API key. Circle Wallets needs CIRCLE_API_KEY and CIRCLE_ENTITY_SECRET on the server only (none are set yet).
- vite.config.ts proxies /api to the local server (127.0.0.1:3001).

## Dashboard redesign (reference layout)
- Overview order: header (logo, Built on Arc badge, theme, notification bell, wallet), gradient balance card with glowing logo, Send | Receive | Swap | Bridge row, Recent Activity, one Circle shortcut row (USDC, Wallets, CCTP V2, Gateway, Paymaster, Contracts, More).
- Mobile bottom nav is fixed with five items: Overview, Vault, Cross-chain, Morpho, Settings. The sidebar (lg+) lists all eight. Send & Receive, Circle Ecosystem and Transactions open from shortcuts and View All.
- Swap (src/circle/SwapPanel.tsx) uses Circle App Kit keyless swaps for USDC and EURC on Arc. Deposit and Withdraw live on the Vault page.
- The notification bell lists this session's real submitted transactions (src/hooks/sessionTxs.ts).
- Update: the mobile bottom nav (src/components/BottomNav.tsx) is now ONE scrollable row of ten items (Overview, Vault, Cross-chain, Morpho, Wallets, CCTP V2, Gateway, Paymaster, Contracts, Settings), each with its own color and CSS animation (keyframes in index.css). Wallets, Paymaster and Contracts open panels on the Circle page; CCTP V2 and Gateway open the matching Cross-chain tab.
