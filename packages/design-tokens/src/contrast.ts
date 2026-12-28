// WCAG 2.x contrast-ratio helpers, operating on this package's own oklch()-authored
// tokens (via oklchToHex, see oklch.ts) as well as plain #rrggbb strings. Backs
// contrast.test.ts's non-regression guard and is exported for any consumer
// that needs to reason about contrast at runtime rather than only in CI.

import { oklchToHex } from './oklch'

function hexToRgb(hex: string): { r: number; g: number; b: number } {
	const normalized = hex.replace('#', '')
	return {
		r: Number.parseInt(normalized.slice(0, 2), 16),
		g: Number.parseInt(normalized.slice(2, 4), 16),
		b: Number.parseInt(normalized.slice(4, 6), 16),
	}
}

function channelLuminance(channel: number): number {
	const c = channel / 255
	return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** WCAG relative luminance (0 = black, 1 = white) of a `#rrggbb` or `oklch(...)` color. */
export function relativeLuminance(color: string): number {
	const hex = color.startsWith('oklch(') ? oklchToHex(color) : color
	const { r, g, b } = hexToRgb(hex)
	return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b)
}

/** WCAG contrast ratio (1 to 21) between two colors — order doesn't matter. */
export function contrastRatio(a: string, b: string): number {
	const la = relativeLuminance(a)
	const lb = relativeLuminance(b)
	const lighter = Math.max(la, lb)
	const darker = Math.min(la, lb)
	return (lighter + 0.05) / (darker + 0.05)
}
