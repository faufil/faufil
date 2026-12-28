import { resolveQueryLoadState } from './query-load-state'

describe('resolveQueryLoadState', () => {
	it('reads a first load in flight as loading', () => {
		expect(resolveQueryLoadState({ status: 'pending', fetchStatus: 'fetching' })).toBe('loading')
	})

	// The trap the ADR calls central: once `onlineManager` is wired, a query with no
	// Liaison is `paused` and STILL `isPending`. A screen reading only that boolean
	// draws the same spinner — on a request that was never sent.
	it('tells a paused query apart from one that is genuinely loading', () => {
		expect(resolveQueryLoadState({ status: 'pending', fetchStatus: 'paused' })).toBe('paused')
	})

	it('reads a settled query with data as ready', () => {
		expect(resolveQueryLoadState({ status: 'success', fetchStatus: 'idle' })).toBe('ready')
	})

	// Showing known data while a refresh is in flight is right; hiding it would make
	// the map blink on every 15s poll.
	it('stays ready while a background refetch runs over existing data', () => {
		expect(resolveQueryLoadState({ status: 'success', fetchStatus: 'fetching' })).toBe('ready')
	})

	// Data in hand, refresh paused: still ready. Whether that data is *current* is a
	// question of Fraîcheur, marked per entity — not a reason to blank the screen.
	it('stays ready when a refetch is paused over existing data', () => {
		expect(resolveQueryLoadState({ status: 'success', fetchStatus: 'paused' })).toBe('ready')
	})

	it('reads a failed query as an error', () => {
		expect(resolveQueryLoadState({ status: 'error', fetchStatus: 'idle' })).toBe('error')
	})

	// An error over stale data is the one case where a screen must stop pretending:
	// what it shows is no longer known to be current, and the crew needs the retry.
	it('lets an error win over previously-held data', () => {
		expect(resolveQueryLoadState({ status: 'error', fetchStatus: 'fetching' })).toBe('error')
	})

	// A pending query that is neither fetching nor paused (disabled, or between
	// retries) is still "nothing to show yet" — never silently ready.
	it('reads an idle pending query as loading, not ready', () => {
		expect(resolveQueryLoadState({ status: 'pending', fetchStatus: 'idle' })).toBe('loading')
	})
})
