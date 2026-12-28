// apps/command has no explicit `--space-*` custom properties — it relies on
// Tailwind's implicit default scale (4px base) via utility classes. This is
// the same 4px-base scale as a standalone numeric export, for apps/field's
// StyleSheet (no Tailwind engine there) to consume directly. New canonical
// source for this scale, not ported from index.css (nothing to sync against).
export const spacing = {
	1: 4,
	2: 8,
	3: 12,
	4: 16,
	5: 20,
	6: 24,
	8: 32,
	10: 40,
	12: 48,
	16: 64,
} as const
