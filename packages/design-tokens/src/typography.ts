// Mirrors apps/command/src/index.css's `@theme inline` --font-*/--text-*/
// --leading-*/--font-weight-* (rem values converted to px at the browser's
// 16px root) — kept in sync with index.css by sync.test.ts.
export const fontFamily = {
	sans: '"Lato", sans-serif',
	heading: '"Outfit", sans-serif',
	logo: '"Outfit", sans-serif',
} as const

export const fontSize = {
	xs: 12,
	sm: 12.8,
	base: 15,
	lg: 17,
	xl: 20,
	'2xl': 24,
	'3xl': 30,
	'4xl': 40,
	'5xl': 52,
} as const

// Multipliers, not px — React Native's `lineHeight` style wants an absolute
// pixel value, so consumers compute `fontSize.x * lineHeight.y` themselves.
export const lineHeight = {
	tight: 1.2,
	snug: 1.35,
	normal: 1.5,
	relaxed: 1.65,
} as const

// String literals (not numbers) — React Native's `fontWeight` style only
// accepts this shape.
export const fontWeight = {
	normal: '400',
	medium: '500',
	semibold: '600',
	bold: '700',
} as const
