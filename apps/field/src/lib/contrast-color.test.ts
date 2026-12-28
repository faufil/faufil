import { themeColors } from '../theme'
import { resolveForegroundColor, resolveIconColor } from './contrast-color'

describe('resolveForegroundColor', () => {
	it('picks the light token foreground on a dark background', () => {
		expect(resolveForegroundColor('#000000')).toBe(themeColors.light.primaryForeground)
		// A dark navy, the kind of Organization-chosen POI Type colour the issue
		// is about — not a synthetic extreme.
		expect(resolveForegroundColor('#1a2540')).toBe(themeColors.light.primaryForeground)
	})

	it('picks the dark token foreground on a light background', () => {
		expect(resolveForegroundColor('#ffffff')).toBe(themeColors.light.foreground)
		// The issue's own example: a light yellow POI Type colour, the exact case
		// a hardcoded white icon disappears on.
		expect(resolveForegroundColor('#f5e642')).toBe(themeColors.light.foreground)
	})

	it('never returns a raw #000/#fff — only the two design-token tones', () => {
		for (const bg of ['#000000', '#ffffff', '#1a2540', '#f5e642', '#808080']) {
			const fg = resolveForegroundColor(bg)
			expect([themeColors.light.foreground, themeColors.light.primaryForeground]).toContain(fg)
		}
	})

	it('flips sides around the contrast threshold', () => {
		// Computed against the current themeColors.light.foreground/primaryForeground pair:
		// #686868 sits just below the crossover luminance (light foreground
		// reads better), #868686 just above it (dark foreground reads better).
		// Update these two fixtures if either token's lightness ever changes.
		expect(resolveForegroundColor('#686868')).toBe(themeColors.light.primaryForeground)
		expect(resolveForegroundColor('#868686')).toBe(themeColors.light.foreground)
	})

	it('falls back to the dark foreground for anything that is not a plain #rrggbb hex', () => {
		expect(resolveForegroundColor('#12345')).toBe(themeColors.light.foreground)
		expect(resolveForegroundColor('#gggggg')).toBe(themeColors.light.foreground)
		expect(resolveForegroundColor('')).toBe(themeColors.light.foreground)
		expect(resolveForegroundColor('oklch(0.5 0.1 30)')).toBe(themeColors.light.foreground)
		expect(resolveForegroundColor('red')).toBe(themeColors.light.foreground)
	})
})

describe('resolveIconColor', () => {
	it('puts a light icon on the default catalog red and blue, which clear 3:1 against it', () => {
		// Both lose to near-black under resolveForegroundColor's max-contrast rule,
		// which drew a dark glyph on the "+" rail's red and blue bubbles.
		expect(resolveIconColor('#ef4444')).toBe(themeColors.light.primaryForeground)
		expect(resolveIconColor('#3b82f6')).toBe(themeColors.light.primaryForeground)
	})

	it('keeps a dark icon on backgrounds too light for a light glyph', () => {
		expect(resolveIconColor('#22c55e')).toBe(themeColors.light.foreground)
		expect(resolveIconColor('#eab308')).toBe(themeColors.light.foreground)
		expect(resolveIconColor('#ffffff')).toBe(themeColors.light.foreground)
	})

	it('falls back to the dark foreground for anything that is not a plain #rrggbb hex', () => {
		expect(resolveIconColor('red')).toBe(themeColors.light.foreground)
	})
})
