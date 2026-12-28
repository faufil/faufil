import { categorizeStatuses, isLocked, isOther, isRecommended } from './status-drawer-logic'

describe('status-drawer-logic', () => {
	it('never places the current status in any section', () => {
		for (const current of [
			'available',
			'en_route',
			'active',
			'unavailable',
			'out_of_service',
		] as const) {
			const { recommended, locked, other } = categorizeStatuses(current)
			expect([...recommended, ...locked, ...other]).not.toContain(current)
		}
	})

	it('partitions each non-current code into exactly one section', () => {
		for (const current of [
			'available',
			'en_route',
			'active',
			'unavailable',
			'out_of_service',
		] as const) {
			const { recommended, locked, other } = categorizeStatuses(current)
			const all = [...recommended, ...locked, ...other]
			// 5 codes minus the current one, no duplicates.
			expect(all).toHaveLength(4)
			expect(new Set(all).size).toBe(4)
		}
	})

	it('leads with the mission target (active) recommended from available', () => {
		const { recommended, locked, other } = categorizeStatuses('available')
		expect(recommended).toEqual(['active', 'unavailable'])
		// en_route is auto-managed and not recommended from available → locked.
		expect(locked).toEqual(['en_route'])
		expect(other).toEqual(['out_of_service'])
	})

	it('locks the auto statuses a responder should not hand-pick while en_route', () => {
		const { recommended, locked, other } = categorizeStatuses('en_route')
		expect(recommended).toEqual(['active'])
		// available is auto + not recommended → locked (pedagogical).
		expect(locked).toEqual(['available'])
		expect(other).toEqual(['unavailable', 'out_of_service'])
	})

	it('surfaces the off-ramps as actions from active', () => {
		const { recommended, other } = categorizeStatuses('active')
		expect(recommended).toEqual(['available', 'unavailable'])
		// out_of_service is a manual off-ramp, not recommended → action.
		expect(other).toContain('out_of_service')
	})

	it('agrees between the predicate helpers and the categorization', () => {
		const current = 'available'
		const { recommended, locked, other } = categorizeStatuses(current)
		for (const code of recommended) expect(isRecommended(current, code)).toBe(true)
		for (const code of locked) expect(isLocked(current, code)).toBe(true)
		for (const code of other) expect(isOther(current, code)).toBe(true)
	})
})
