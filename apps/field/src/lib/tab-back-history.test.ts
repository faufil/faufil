import {
	type BackDecision,
	popVisitedTab,
	pushVisitedTab,
	resolveBackDecision,
} from './tab-back-history'

describe('tab-back-history', () => {
	describe('pushVisitedTab', () => {
		it('appends a newly visited tab to the end (most-recent last)', () => {
			expect(pushVisitedTab(['Map'], 'Me')).toEqual(['Map', 'Me'])
		})

		it('moves a re-visited tab back to the top instead of duplicating it', () => {
			expect(pushVisitedTab(['Map', 'Me', 'Messages'], 'Map')).toEqual(['Me', 'Messages', 'Map'])
		})

		it('is a no-op-shaped move when re-pushing the current top', () => {
			expect(pushVisitedTab(['Map', 'Me'], 'Me')).toEqual(['Map', 'Me'])
		})
	})

	describe('popVisitedTab', () => {
		it('drops the current (top) entry', () => {
			expect(popVisitedTab(['Map', 'Me', 'Messages'])).toEqual(['Map', 'Me'])
		})

		it('is safe on an empty history', () => {
			expect(popVisitedTab([])).toEqual([])
		})
	})

	describe('resolveBackDecision', () => {
		it('leaves to the picker from the first-visited tab (single entry)', () => {
			expect(resolveBackDecision(['Map'])).toEqual<BackDecision>({ type: 'leave' })
		})

		it('leaves to the picker when history is empty', () => {
			expect(resolveBackDecision([])).toEqual<BackDecision>({ type: 'leave' })
		})

		it('steps back to the previously-visited tab when ≥2 tabs were visited', () => {
			expect(resolveBackDecision(['Map', 'Me'])).toEqual<BackDecision>({ type: 'tab', tab: 'Map' })
			expect(resolveBackDecision(['Map', 'Me', 'Messages'])).toEqual<BackDecision>({
				type: 'tab',
				tab: 'Me',
			})
		})
	})

	// The whole point: a realistic Map→Me→Messages walk, then three back gestures,
	// unwinds one distinct tab at a time and finally leaves to the picker — never
	// jumping to a fixed default and never falling off the end into "exit the app".
	it('unwinds visited tabs in reverse order, then leaves', () => {
		let history: string[] = []
		history = pushVisitedTab(history, 'Map') // initial tab
		history = pushVisitedTab(history, 'Me')
		history = pushVisitedTab(history, 'Messages')
		expect(history).toEqual(['Map', 'Me', 'Messages'])

		// first back → Me
		let decision = resolveBackDecision(history)
		expect(decision).toEqual({ type: 'tab', tab: 'Me' })
		history = popVisitedTab(history)
		expect(history).toEqual(['Map', 'Me'])

		// second back → Map
		decision = resolveBackDecision(history)
		expect(decision).toEqual({ type: 'tab', tab: 'Map' })
		history = popVisitedTab(history)
		expect(history).toEqual(['Map'])

		// third back → leave to the operations list
		decision = resolveBackDecision(history)
		expect(decision).toEqual({ type: 'leave' })
	})
})
