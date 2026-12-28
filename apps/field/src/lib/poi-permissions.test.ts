import { canModifyPoi } from './poi-permissions'

describe('canModifyPoi', () => {
	const me = 'user-me'
	const other = 'user-other'

	it('lets an Operation Admin modify any POI — including a PC-created one with no author', () => {
		expect(canModifyPoi({ myRole: 'ADMIN', currentUserId: me, poiCreatedByUserId: null })).toBe(
			true,
		)
		expect(canModifyPoi({ myRole: 'ADMIN', currentUserId: me, poiCreatedByUserId: other })).toBe(
			true,
		)
	})

	it('lets an Éditeur modify any POI', () => {
		expect(canModifyPoi({ myRole: 'EDITOR', currentUserId: me, poiCreatedByUserId: other })).toBe(
			true,
		)
	})

	it('lets the author modify their own POI, whatever their role', () => {
		expect(canModifyPoi({ myRole: 'MEMBER', currentUserId: me, poiCreatedByUserId: me })).toBe(true)
		// The author right is independent of role (mirrors the server) — even a
		// role with no create door keeps edit rights over a POI it did author.
		expect(canModifyPoi({ myRole: 'OBSERVER', currentUserId: me, poiCreatedByUserId: me })).toBe(
			true,
		)
	})

	it("denies a Membre on someone else's POI", () => {
		expect(canModifyPoi({ myRole: 'MEMBER', currentUserId: me, poiCreatedByUserId: other })).toBe(
			false,
		)
	})

	it('denies a Membre on a PC-created POI (no author to match)', () => {
		expect(canModifyPoi({ myRole: 'MEMBER', currentUserId: me, poiCreatedByUserId: null })).toBe(
			false,
		)
	})

	it('denies an Observateur on a POI they did not author', () => {
		expect(canModifyPoi({ myRole: 'OBSERVER', currentUserId: me, poiCreatedByUserId: other })).toBe(
			false,
		)
	})

	it('is defensive about a missing role or user id', () => {
		expect(canModifyPoi({ myRole: null, currentUserId: me, poiCreatedByUserId: me })).toBe(true)
		expect(canModifyPoi({ myRole: undefined, currentUserId: null, poiCreatedByUserId: null })).toBe(
			false,
		)
		expect(canModifyPoi({ myRole: 'MEMBER', currentUserId: null, poiCreatedByUserId: me })).toBe(
			false,
		)
	})
})
