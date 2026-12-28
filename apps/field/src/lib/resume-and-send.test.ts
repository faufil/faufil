import { findResumeStatus, findStatusById } from './resume-and-send'

const AVAILABLE = { id: 'st-available', code: 'available' as const, label: null }
const UNAVAILABLE = { id: 'st-unavailable', code: 'unavailable' as const, label: null }
const OUT_OF_SERVICE = { id: 'st-oos', code: 'out_of_service' as const, label: null }

// Leaving a pause is always an explicit re-declaration to `available`,
// never a restore of whatever the Moyen was before.
describe('findResumeStatus', () => {
	it('finds the Operation’s own available status', () => {
		expect(findResumeStatus([UNAVAILABLE, AVAILABLE, OUT_OF_SERVICE])).toEqual(AVAILABLE)
	})

	// The Operation's referential is what it is: if `available` is missing, the caller
	// has to surface a failure rather than invent a status id.
	it('is null when the Operation has no available status', () => {
		expect(findResumeStatus([UNAVAILABLE])).toBeNull()
		expect(findResumeStatus([])).toBeNull()
		expect(findResumeStatus(undefined)).toBeNull()
	})

	// Matching is on the stable `code`, never on a label: an
	// Organization that renamed its `available` status must still be found.
	it('matches on the code, not the label', () => {
		const renamed = { id: 'st-1', code: 'available' as const, label: 'Sur l’air' }
		expect(findResumeStatus([renamed])).toEqual(renamed)
	})
})

describe('findStatusById', () => {
	it('resolves the current status so the confirmation can name it', () => {
		expect(findStatusById([AVAILABLE, UNAVAILABLE], 'st-unavailable')).toEqual(UNAVAILABLE)
	})

	it('is null for an unknown or absent id', () => {
		expect(findStatusById([AVAILABLE], 'nope')).toBeNull()
		expect(findStatusById([AVAILABLE], null)).toBeNull()
		expect(findStatusById(undefined, 'st-available')).toBeNull()
	})
})
