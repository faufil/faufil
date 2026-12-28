import { isMoyenUnavailable } from './unavailable-banner'

const STATUSES = [
	{ id: 'st-available', code: 'available' as const },
	{ id: 'st-active', code: 'active' as const },
	{ id: 'st-unavailable', code: 'unavailable' as const },
	{ id: 'st-custom', code: null },
]

describe('isMoyenUnavailable', () => {
	it('is false without an active assignment (no Moyen to be unavailable)', () => {
		expect(isMoyenUnavailable(null, STATUSES)).toBe(false)
		expect(isMoyenUnavailable(undefined, STATUSES)).toBe(false)
	})

	it('is true when the assignment resolves to the unavailable status', () => {
		expect(isMoyenUnavailable({ assetStatusId: 'st-unavailable' }, STATUSES)).toBe(true)
	})

	it('is false when the assignment resolves to any other status', () => {
		expect(isMoyenUnavailable({ assetStatusId: 'st-available' }, STATUSES)).toBe(false)
		expect(isMoyenUnavailable({ assetStatusId: 'st-active' }, STATUSES)).toBe(false)
		expect(isMoyenUnavailable({ assetStatusId: 'st-custom' }, STATUSES)).toBe(false)
	})

	it('is false while the status list is still loading', () => {
		expect(isMoyenUnavailable({ assetStatusId: 'st-unavailable' }, undefined)).toBe(false)
	})

	it('is false when the assignment references an unknown status id', () => {
		expect(isMoyenUnavailable({ assetStatusId: 'st-gone' }, STATUSES)).toBe(false)
	})
})
