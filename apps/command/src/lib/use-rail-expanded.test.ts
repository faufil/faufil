import { describe, expect, it } from 'vitest'

import { resolveRailExpanded } from './use-rail-expanded'

describe('resolveRailExpanded (the rail opens expanded by default)', () => {
	it('expands on a first visit, before the user has ever chosen — no stored value yet', () => {
		expect(resolveRailExpanded(null)).toBe(true)
	})

	it('respects a persisted choice to collapse', () => {
		expect(resolveRailExpanded('false')).toBe(false)
	})

	it('respects a persisted choice to stay expanded', () => {
		expect(resolveRailExpanded('true')).toBe(true)
	})
})
