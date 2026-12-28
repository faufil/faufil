import { describe, expect, it } from 'vitest'

import { canSetUp, pendingSetup } from './parametres-pending'

const member = (
	userId: string,
	{ role = 'MEMBER', isPublicLinkService = false, isAgent = false } = {},
) => ({ userId, role, isPublicLinkService, isAgent })

const perimeter = { west: 5.3, south: 44.7, east: 5.46, north: 44.81 }

const nothing = {
	assets: [],
	members: [member('me', { role: 'ADMIN' })],
	invitations: [],
	responders: [],
	currentUserId: 'me',
	operation: { perimeter: null, sosEnabled: false },
}

const everything = {
	assets: [{}],
	members: [member('me', { role: 'ADMIN' }), member('other', { role: 'ADMIN' })],
	invitations: [],
	responders: [{}],
	currentUserId: 'me',
	operation: { perimeter, sosEnabled: true },
}

describe('pendingSetup', () => {
	it('lists everything on a new Operation, where the only member is its creator', () => {
		expect(pendingSetup(nothing)).toEqual([
			'moyens',
			'participants',
			'zone',
			'sos',
			'responders',
			'admins',
		])
	})

	it('lists nothing once every point is set', () => {
		expect(pendingSetup(everything)).toEqual([])
	})

	it('drops a line once it is set', () => {
		expect(pendingSetup({ ...nothing, assets: [{}] })).not.toContain('moyens')
		expect(pendingSetup({ ...nothing, invitations: [{}] })).not.toContain('participants')
		expect(pendingSetup({ ...nothing, operation: { perimeter, sosEnabled: true } })).not.toEqual(
			expect.arrayContaining(['zone', 'sos']),
		)
		expect(pendingSetup({ ...nothing, responders: [{}] })).not.toContain('responders')
	})

	it('waits for the Responsables d’alerte to load before listing them', () => {
		expect(pendingSetup({ ...nothing, responders: undefined })).not.toContain('responders')
	})

	it('does not count an Agent Admin, nor a public link, as a second Admin', () => {
		const withAgent = [
			...everything.members.slice(0, 1),
			member('bot', { role: 'ADMIN', isAgent: true }),
		]
		expect(pendingSetup({ ...everything, members: withAgent })).toEqual(['admins'])
		const withLink = [
			...everything.members.slice(0, 1),
			member('link', { role: 'ADMIN', isPublicLinkService: true }),
		]
		expect(pendingSetup({ ...everything, members: withLink })).toEqual(['participants', 'admins'])
	})

	it('does not count an Éditeur as an Admin', () => {
		const members = [member('me', { role: 'ADMIN' }), member('other', { role: 'EDITOR' })]
		expect(pendingSetup({ ...everything, members })).toEqual(['admins'])
	})
})

describe('canSetUp', () => {
	const open = { canManageOps: true, readOnly: false, operation: { status: 'ACTIVE' } }

	it('is for who can change the settings', () => {
		expect(canSetUp(open)).toBe(true)
		expect(canSetUp({ ...open, canManageOps: false })).toBe(false)
		expect(canSetUp({ ...open, readOnly: true })).toBe(false)
	})

	it('is off on a closed Operation', () => {
		expect(canSetUp({ ...open, operation: { status: 'CLOSED' } })).toBe(false)
	})
})
