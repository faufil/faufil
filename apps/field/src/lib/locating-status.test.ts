import { resolveLocatingStatus } from './locating-status'

const t = (key: string) => key

describe('resolveLocatingStatus', () => {
	// One row per state of `assignment.myCurrent`, then the Moyen's own states.
	it.each([
		['loading', false, false, { spinner: true, text: 'operations.loading' }],
		['paused', false, false, { spinner: false, text: 'field.loadState.paused' }],
		['error', false, false, { spinner: false, text: 'field.loadState.error' }],
		['none', true, false, { spinner: false, text: 'field.asset.waiting' }],
		['assigned', false, false, { spinner: true, text: 'field.map.locating' }],
		['assigned', true, true, { spinner: false, text: 'field.map.locatingPaused' }],
		['assigned', false, true, null],
	] as const)(
		'Assignment %s, paused %s, reading %s',
		(assignment, isPaused, hasReading, expected) => {
			expect(resolveLocatingStatus(t, { assignment, isPaused, hasReading })).toEqual(expected)
		},
	)
})
