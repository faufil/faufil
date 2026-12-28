import { describe, expect, it } from 'vitest'

import { semanticDark, semanticLight } from './colors'
import { contrastRatio } from './contrast'
import { oklchToHex } from './oklch'
import { hexToOklch } from './oklch-from-hex'
import { TEXT_MIN_CONTRAST, readableOn, statusBadgeColors } from './status-badge'

// The five statuses every Organization starts with (packages/shared asset-status-defaults),
// then colors an Organization may pick at the edges: black, white, pure yellow.
const DEFAULT_STATUS_COLORS = ['#15803d', '#1d4ed8', '#6d28d9', '#57534e', '#b91c1c']
const EXTREME_COLORS = ['#000000', '#ffffff', '#ffff00']

const surfaces = {
	light: [oklchToHex(semanticLight.card), oklchToHex(semanticLight.muted)],
	dark: [oklchToHex(semanticDark.card), oklchToHex(semanticDark.muted)],
}

describe('status badge', () => {
	describe.each(['light', 'dark'] as const)('%s theme', (theme) => {
		it.each([...DEFAULT_STATUS_COLORS, ...EXTREME_COLORS])(
			'%s reads at 4.5:1 on its tint, the card and muted',
			(color) => {
				const { text, background } = statusBadgeColors(color)[theme]
				expect(contrastRatio(text, background)).toBeGreaterThanOrEqual(TEXT_MIN_CONTRAST)
				for (const surface of surfaces[theme])
					expect(contrastRatio(text, surface)).toBeGreaterThanOrEqual(TEXT_MIN_CONTRAST)
			},
		)
	})

	it('keeps a color that already reads, as in light for the default blue', () => {
		expect(statusBadgeColors('#1d4ed8').light.text).toBe('#1d4ed8')
	})

	it('keeps the hue when it lightens a dark color', () => {
		const original = hexToOklch('#1d4ed8')
		const lightened = hexToOklch(statusBadgeColors('#1d4ed8').dark.text)
		expect(lightened.l).toBeGreaterThan(original.l)
		expect(Math.abs(lightened.h - original.h)).toBeLessThan(10)
	})

	it('tints the card with 15 % of the color', () => {
		expect(statusBadgeColors('#000000').light.background).toBe('#d9d9d9')
	})
})

describe('readableOn', () => {
	it('falls back to black, or white, when no lightness of the hue is enough', () => {
		expect(readableOn('#808080', '#808080', 21)).toBe('#000000')
		expect(readableOn('#202020', '#202020', 21)).toBe('#ffffff')
	})
})

describe('hexToOklch', () => {
	it.each(['#15803d', '#1d4ed8', '#ffff00', '#000000', '#ffffff'])(
		'round-trips %s through oklchToHex',
		(hex) => {
			const { l, c, h } = hexToOklch(hex)
			expect(oklchToHex(`oklch(${l.toFixed(6)} ${c.toFixed(6)} ${h.toFixed(4)})`)).toBe(hex)
		},
	)
})
