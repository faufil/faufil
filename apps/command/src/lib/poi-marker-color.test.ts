import { describe, expect, it } from 'vitest'

import { resolvePoiColorOnWhite } from './poi-marker-color'

describe('resolvePoiColorOnWhite', () => {
	it('keeps a color that is already readable on white', () => {
		expect(resolvePoiColorOnWhite('#2563eb')).toBe('#2563eb')
		expect(resolvePoiColorOnWhite('#ef4444')).toBe('#ef4444')
	})

	it('darkens a very light color', () => {
		const out = resolvePoiColorOnWhite('#fde047')
		expect(out).not.toBe('#fde047')
		expect(out).toMatch(/^#[0-9a-f]{6}$/)
		expect(Number.parseInt(out.slice(1, 3), 16)).toBeLessThan(0xfd)
	})

	it('darkens near-white without looping forever', () => {
		expect(resolvePoiColorOnWhite('#ffffff')).toMatch(/^#[0-9a-f]{6}$/)
	})

	it('passes CSS tokens through', () => {
		expect(resolvePoiColorOnWhite('var(--primary)')).toBe('var(--primary)')
	})
})
