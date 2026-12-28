// Mirrors apps/command/src/index.css's `@theme inline` --radius-* scale
// (calc(var(--radius) * N), --radius: 0.625rem = 10px at the 16px root) —
// kept in sync with index.css by sync.test.ts.
const base = 10

export const radius = {
	sm: base * 0.6,
	md: base * 0.8,
	lg: base,
	xl: base * 1.4,
	'2xl': base * 1.8,
	'3xl': base * 2.2,
	'4xl': base * 2.6,
} as const
