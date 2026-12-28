import { computeAppStateTransition } from './app-state-transition'

describe('computeAppStateTransition', () => {
	it('starts the clock on the first move away from active, reporting no duration yet', () => {
		const result = computeAppStateTransition(null, 'background', 1_000)

		expect(result).toEqual({ backgroundEnteredAt: 1_000, backgroundDurationMs: null })
	})

	it('does not reset the clock on a further non-active transition (iOS "inactive")', () => {
		const result = computeAppStateTransition(1_000, 'inactive', 5_000)

		expect(result).toEqual({ backgroundEnteredAt: 1_000, backgroundDurationMs: null })
	})

	it('computes the elapsed duration and clears the clock on returning to active', () => {
		const result = computeAppStateTransition(1_000, 'active', 5_000)

		expect(result).toEqual({ backgroundEnteredAt: null, backgroundDurationMs: 4_000 })
	})

	it('reports no duration on returning to active with no tracked entry (e.g. cold launch)', () => {
		const result = computeAppStateTransition(null, 'active', 5_000)

		expect(result).toEqual({ backgroundEnteredAt: null, backgroundDurationMs: null })
	})

	it('reproduces the real FIELD-2 session length end to end', () => {
		const enteredBackground = computeAppStateTransition(null, 'background', 0)
		const fourHours34Min = 4 * 60 * 60_000 + 34 * 60_000
		const returnedToForeground = computeAppStateTransition(
			enteredBackground.backgroundEnteredAt,
			'active',
			fourHours34Min,
		)

		expect(returnedToForeground.backgroundDurationMs).toBe(fourHours34Min)
	})
})
