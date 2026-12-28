import { isPoiVanished, shouldReseedPoiForm } from './poi-form-identity'

describe('shouldReseedPoiForm', () => {
	it('reseeds when no POI has been seeded yet', () => {
		expect(shouldReseedPoiForm('poi-1', null)).toBe(true)
	})

	it('reseeds when a different POI (a different id) is handed in', () => {
		expect(shouldReseedPoiForm('poi-2', 'poi-1')).toBe(true)
	})

	it('does not reseed for the same id, even if the object identity changed', () => {
		expect(shouldReseedPoiForm('poi-1', 'poi-1')).toBe(false)
	})

	it('does not reseed when there is no POI (id undefined)', () => {
		expect(shouldReseedPoiForm(undefined, 'poi-1')).toBe(false)
	})
})

describe('isPoiVanished', () => {
	it('is false before any POI has ever been seeded', () => {
		expect(isPoiVanished(false, null)).toBe(false)
	})

	it('is false while the POI is still present', () => {
		expect(isPoiVanished(true, 'poi-1')).toBe(false)
	})

	it('is true when a previously-seeded POI disappears', () => {
		expect(isPoiVanished(false, 'poi-1')).toBe(true)
	})

	it('is false once seenPoiId has been cleared (a deliberate close)', () => {
		expect(isPoiVanished(false, null)).toBe(false)
	})
})
