import { resolveAssignmentState } from './assignment-state'

describe('resolveAssignmentState', () => {
	it.each([
		['loading', 'the first request is in flight', 'pending', 'fetching', undefined],
		['paused', 'the first request waits for a link', 'pending', 'paused', undefined],
		['error', 'the first request failed', 'error', 'idle', undefined],
		['none', 'the server answered without a Moyen', 'success', 'idle', null],
		['assigned', 'the server answered with a Moyen', 'success', 'idle', { assetId: 'a' }],
		['assigned', 'a refresh failed after a Moyen was known', 'error', 'idle', { assetId: 'a' }],
		['none', 'a refresh failed after "no Moyen" was known', 'error', 'idle', null],
		[
			'assigned',
			'a refresh waits for a link after a Moyen was known',
			'success',
			'paused',
			{ assetId: 'a' },
		],
	] as const)('is %s when %s', (expected, _when, status, fetchStatus, data) => {
		expect(resolveAssignmentState({ status, fetchStatus, data })).toBe(expected)
	})
})
