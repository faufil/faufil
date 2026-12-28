// Canonical NAVIS color tokens — the single source of truth for both apps.
// apps/command consumes these as CSS custom properties (oklch is valid CSS,
// copied verbatim into src/index.css — kept in sync by this package's
// sync.test.ts, which parses that file and diffs it against these values).
// apps/field has no CSS engine, so it derives hex at import time via
// `oklchToHex` (see oklch.ts) rather than hand-maintaining a second palette.
//
// Primary: green (hue 134.9). Secondary: gold/olive (hue 95). Both are
// deliberate brand hues, not derived from the original teal scaffold.
export const primary = {
	50: 'oklch(0.97 0.024 134.9)',
	100: 'oklch(0.93 0.054 134.9)',
	200: 'oklch(0.85 0.084 134.9)',
	300: 'oklch(0.75 0.12 134.9)',
	400: 'oklch(0.63 0.138 134.9)',
	500: 'oklch(0.5 0.15 134.9)',
	600: 'oklch(0.42 0.138 134.9)',
	700: 'oklch(0.34 0.12 134.9)',
	800: 'oklch(0.27 0.096 134.9)',
	900: 'oklch(0.2 0.072 134.9)',
} as const

export const secondary = {
	50: 'oklch(0.97 0.015 95)',
	100: 'oklch(0.93 0.035 95)',
	200: 'oklch(0.85 0.05 95)',
	300: 'oklch(0.75 0.065 95)',
	400: 'oklch(0.63 0.08 95)',
	500: 'oklch(0.5 0.09 95)',
	600: 'oklch(0.42 0.08 95)',
	700: 'oklch(0.34 0.07 95)',
	800: 'oklch(0.27 0.055 95)',
	900: 'oklch(0.2 0.04 95)',
} as const

// Warmed neutrals (stone tint) — replaces the shadcn scaffold's 0-chroma
// grays per the "tons chauds, rassurant" brief. Independent of the brand hues.
// navigation-style blue (hue 240), used for the POI dispatch route line
// on App Terrain's map: no other scale in this file reads as "route on a map"
// the way a saturated blue does in every mainstream navigation app. Not a
// brand hue like primary/secondary — purely a map-affordance color.
export const blue = {
	50: 'oklch(0.97 0.015 240)',
	100: 'oklch(0.93 0.035 240)',
	200: 'oklch(0.85 0.065 240)',
	300: 'oklch(0.75 0.1 240)',
	400: 'oklch(0.68 0.135 240)',
	500: 'oklch(0.6 0.17 240)',
	600: 'oklch(0.52 0.18 240)',
	700: 'oklch(0.44 0.16 240)',
	800: 'oklch(0.34 0.12 240)',
	900: 'oklch(0.25 0.09 240)',
} as const

export const warm = {
	25: 'oklch(0.99 0.004 75)',
	50: 'oklch(0.97 0.006 70)',
	100: 'oklch(0.94 0.008 68)',
	200: 'oklch(0.88 0.01 66)',
	300: 'oklch(0.78 0.012 64)',
	400: 'oklch(0.64 0.014 62)',
	500: 'oklch(0.52 0.014 60)',
	600: 'oklch(0.42 0.013 58)',
	700: 'oklch(0.33 0.012 56)',
	800: 'oklch(0.24 0.01 54)',
	900: 'oklch(0.16 0.008 52)',
} as const

export const amber = {
	100: 'oklch(0.94 0.05 75)',
	300: 'oklch(0.85 0.1 72)',
	500: 'oklch(0.78 0.15 70)',
	700: 'oklch(0.55 0.14 60)',
	900: 'oklch(0.32 0.1 55)',
} as const

export const red = {
	100: 'oklch(0.92 0.05 25)',
	500: 'oklch(0.577 0.245 27.325)',
	700: 'oklch(0.48 0.2 27)',
} as const

// Semantic aliases, resolved to literal oklch strings (not CSS var()
// indirection — apps/field can't resolve CSS custom properties, so this is
// the flattened form both apps' semantic layer derives from).
export const semanticLight = {
	background: warm[25],
	foreground: warm[900],
	card: 'oklch(1 0 0)',
	cardForeground: warm[900],
	popover: 'oklch(1 0 0)',
	popoverForeground: warm[900],
	primary: 'oklch(0.47 0.15 134.9)',
	primaryForeground: 'oklch(0.99 0.003 80)',
	secondary: secondary[100],
	secondaryForeground: secondary[800],
	muted: warm[100],
	mutedForeground: warm[500],
	accent: warm[100],
	accentForeground: warm[800],
	destructive: 'oklch(0.52 0.21 27)',
	destructiveForeground: 'oklch(0.99 0 0)',
	warning: amber[500],
	warningForeground: amber[900],
	border: warm[200],
	input: warm[200],
	ring: primary[400],
} as const

export const semanticDark = {
	background: 'oklch(0.17 0.008 55)',
	foreground: warm[50],
	card: 'oklch(0.22 0.009 55)',
	cardForeground: warm[50],
	popover: 'oklch(0.22 0.009 55)',
	popoverForeground: warm[50],
	primary: primary[300],
	primaryForeground: 'oklch(0.15 0.02 134.9)',
	secondary: secondary[800],
	secondaryForeground: secondary[50],
	muted: 'oklch(0.28 0.01 55)',
	mutedForeground: warm[300],
	accent: 'oklch(0.28 0.01 55)',
	accentForeground: warm[50],
	destructive: 'oklch(0.75 0.17 22.216)',
	destructiveForeground: 'oklch(0.99 0 0)',
	warning: 'oklch(0.7 0.16 70)',
	warningForeground: 'oklch(0.2 0.05 55)',
	border: 'oklch(1 0 0 / 10%)',
	input: 'oklch(1 0 0 / 15%)',
	ring: primary[400],
} as const
