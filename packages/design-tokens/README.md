# `@faufil/design-tokens`

Design tokens shared by `@faufil/command` (web, Tailwind v4) and `@faufil/field` (React
Native): the one place where colours and typography are defined.

- `src/colors.ts`: the raw scales (`primary`, `secondary`, `blue`, `warm`, `amber`, `red`)
  and the resolved semantic aliases (`semanticLight`/`semanticDark`), all in `oklch()`, the
  format `apps/command/src/index.css` already uses (copied verbatim, checked by
  `sync.test.ts`).
- `src/typography.ts`: font families (`fontFamily`) and type scales (`fontSize`,
  `lineHeight`, `fontWeight`), kept in sync with `apps/command/src/index.css`.
- `src/spacing.ts`, `src/radii.ts`, `src/shadows.ts`: `spacing`/`radius`/`shadow` scales;
  `src/contrast.ts`: `relativeLuminance`/`contrastRatio`.
- `src/oklch.ts`: dependency-free `oklch()` → hex conversion, because React Native cannot
  read `oklch()` in a `StyleSheet`. `apps/field` uses `toHexPalette()` / `toHexSemantic()`
  instead of copying colours by hand. `src/oklch-from-hex.ts` is the way back, hex → OKLCH.
- `src/status-badge.ts`: `statusBadgeColors(color)`, the tint and the label of an Asset
  Status badge in each theme. The label keeps the status hue and moves its lightness until
  it reads at 4.5:1 on the tint, the card and `muted`, whatever colour the Organisation
  picked. `apps/command` reads it through `src/lib/status-badge-style.ts`.

Apart from `statusBadgeColors`, `apps/command` does not read this package at runtime: its
CSS variables remain what Tailwind reads. `sync.test.ts` keeps the two from drifting: change a colour here without
updating `index.css` (or the reverse) and it fails.
