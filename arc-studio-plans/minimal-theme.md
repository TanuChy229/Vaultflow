## Implementation Plan: VaultFlow minimal professional theme with Dark/Light switch

### Summary
Replace the multi-hue look with one restrained palette and add a Dark/Light toggle in the top bar, next to the wallet button. Both themes keep the same layout, functions and contract wiring. Only colors, surfaces and the toggle change.

### Architecture
- Blockchain: no change. Arc Mainnet 5042 and Arc Testnet 5042002, the same contracts and the same Morpho integration.
- Contract: none touched.
- Frontend:
  - Theme tokens: every surface, border and text color becomes a CSS variable defined once for dark and once for light, switched by `data-theme` on the `<html>` element.
  - Palette (both themes): one accent. Pale blue with dark text on dark. Deep navy with white text on light (the Arc Light rule of navy buttons).
  - Dark theme: midnight canvas, quiet translucent cards, hairline borders.
  - Light theme: warm off-white canvas, white cards with 1px light-grey borders, a very soft shadow, slate text.
  - Semantic colors: green, red and amber only, tuned per theme for contrast.
  - Toggle: a 44px sun/moon icon button in the header beside the wallet chip. The choice is saved in localStorage (`vaultflow:theme`). With no saved choice it follows the system setting. A tiny inline script in index.html sets the theme before first paint, so there is no flash.
  - Library sync: ConnectKit's wallet modal and the Sonner toasts follow the chosen theme through their mode and theme props.
- Wallet: ConnectKit stays the default, untouched apart from the theme sync.

### Files to Create/Modify
1. src/index.css: define the full token set for :root[data-theme='dark'] and :root[data-theme='light']: canvas, surface, surface-2, line, ink, muted, accent, accent-ink, success, danger, warn, sheet, nav. Add color-scheme for each theme.
2. index.html: inline pre-paint theme script and color-scheme meta.
3. src/hooks/useTheme.tsx (new): theme context and hook, with localStorage and system-preference fallback.
4. src/components/ThemeToggle.tsx (new): sun/moon button with a short rotate/fade swap, aria-pressed and a label such as "Switch to light theme". Respects reduce-motion.
5. src/components/Header.tsx: place the toggle beside the wallet chip, wrapping gracefully at 360px.
6. src/main.tsx: wrap the app in the theme provider; pass the theme to the ConnectKit provider and the Toaster.
7. src/components/ui.ts: the glass, pill, inner and dark-chip styles read from tokens.
8. Replace hardcoded white-on-dark values (about 35 rgba(255,255,255,...) values and about 25 text-white / bg-white/... classes) with tokens in: ActionBar, ActionSheet, BalanceHero, BottomNav, CopyAddress, Logo (wordmark follows ink; navy tile and cyan chevron stay), MorphoSection, NetworkSwitch, ProfileCard, AmountField, SendPanel, PayPanel, SendSheet, ActivityList, SettingsPanel, App.
9. src/components/BottomNav.tsx: bar background, top fade and gliding pill read from tokens.
10. src/components/SettingsPanel.tsx: add a Theme row (System / Light / Dark) as a second way to change the setting.
11. README.md and AGENTS.md: note the theme tokens and the toggle.

### Build Sequence
1. Define the token set and color-scheme in src/index.css. Add the pre-paint script to index.html.
2. Build useTheme and ThemeToggle. Wire the provider in main.tsx, including ConnectKit and Sonner.
3. Add the toggle to the header and check it at 360px.
4. Migrate the shared surfaces first (ui.ts, the sheet, the bottom nav, the balance card). Then migrate every remaining component, removing hardcoded whites.
5. Tune the light palette: borders, shadow, accent and semantic colors.
6. Add the Theme row to Settings.
7. Run lint and typecheck, then review each screen in both themes: Home, Activity, Profile, Settings, the four action sheets and the Morpho sheets. Check contrast and the empty, loading, error and locked states.
8. Update the docs.

### Done When
- [ ] A sun/moon toggle sits beside the wallet button and switches themes instantly.
- [ ] The choice persists after a reload, and a first visit follows the system setting.
- [ ] There is no flash of the wrong theme on load.
- [ ] Every screen and sheet is readable in both themes. Text meets 4.5:1 contrast; large numbers and controls meet 3:1.
- [ ] The accent appears no more than twice in the first viewport. Green and red are used only for status.
- [ ] The wallet modal and toasts match the chosen theme.
- [ ] No hardcoded white or dark colors remain in the components.
- [ ] Layout is unchanged at 360px, and the toggle does not crowd the wallet chip.
- [ ] Lint and typecheck pass, and no contract, transaction or balance logic has changed.
