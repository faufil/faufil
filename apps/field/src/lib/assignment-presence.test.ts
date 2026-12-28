import { isAssignmentConfirmedAbsent } from './assignment-presence'

describe('isAssignmentConfirmedAbsent', () => {
	it('confirms an absence only once the query has settled with nothing', () => {
		expect(isAssignmentConfirmedAbsent({ loaded: true, fetching: false, assignment: null })).toBe(
			true,
		)
		expect(
			isAssignmentConfirmedAbsent({ loaded: true, fetching: false, assignment: undefined }),
		).toBe(true)
	})

	it('does not confirm an absence while the first load is still in flight', () => {
		expect(
			isAssignmentConfirmedAbsent({ loaded: false, fetching: true, assignment: undefined }),
		).toBe(false)
	})

	// The exact trap to avoid: a PC-side status change invalidates
	// `assignment.myCurrent`, and a refetch must never read as "no Moyen".
	it('does not confirm an absence during an invalidation-driven refetch, even with no data yet', () => {
		expect(isAssignmentConfirmedAbsent({ loaded: true, fetching: true, assignment: null })).toBe(
			false,
		)
	})

	it('does not confirm an absence while a refetch is in flight over existing data', () => {
		expect(
			isAssignmentConfirmedAbsent({ loaded: true, fetching: true, assignment: { id: 'a-1' } }),
		).toBe(false)
	})

	it('does not confirm an absence when an assignment is actually held', () => {
		expect(
			isAssignmentConfirmedAbsent({ loaded: true, fetching: false, assignment: { id: 'a-1' } }),
		).toBe(false)
	})

	// A failed refetch leaves react-query's `isSuccess` false; treating that as a
	// confirmed absence would stop tracking on a network blip.
	it('does not confirm an absence when the query never resolved successfully', () => {
		expect(isAssignmentConfirmedAbsent({ loaded: false, fetching: false, assignment: null })).toBe(
			false,
		)
	})
})
