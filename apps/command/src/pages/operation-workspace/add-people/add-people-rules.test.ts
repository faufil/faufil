import { describe, expect, it } from 'vitest'

import {
	assignableAssets,
	findReusableJoinLink,
	joinLinkChoice,
	temporaryAssetOrganization,
} from './add-people-rules'

const OWNER = 'owner'
const MINE = 'mine'
const THEIRS = 'theirs'

describe('temporaryAssetOrganization', () => {
	const people = [
		{ userId: 'colleague', organizationId: MINE },
		{ userId: 'guest', organizationId: THEIRS },
		{ userId: 'observer', organizationId: null },
	]
	it('uses the person’s Organization when the caller manages it', () => {
		const editor = { isAdmin: false, myOrganizationId: MINE, fallbackOrganizationId: OWNER }
		expect(temporaryAssetOrganization(people, 'colleague', editor)).toBe(MINE)
		expect(temporaryAssetOrganization(people, 'guest', { ...editor, isAdmin: true })).toBe(THEIRS)
	})

	it('falls back to the caller’s own for an Éditeur of an invited Organization', () => {
		const editor = { isAdmin: false, myOrganizationId: MINE, fallbackOrganizationId: OWNER }
		expect(temporaryAssetOrganization(people, 'guest', editor)).toBe(MINE)
		expect(temporaryAssetOrganization(people, 'observer', editor)).toBe(MINE)
	})
})

describe('assignableAssets', () => {
	const assets = [
		{ id: 'a', organizationId: MINE },
		{ id: 'b', organizationId: THEIRS },
	]
	it('shows an Éditeur only the Moyens of his Organization', () => {
		expect(assignableAssets(assets, { isAdmin: false, myOrganizationId: MINE })).toEqual([
			assets[0],
		])
		expect(assignableAssets(assets, { isAdmin: true, myOrganizationId: MINE })).toHaveLength(2)
	})
})

describe('joinLinkChoice and findReusableJoinLink', () => {
	const base = { role: 'MEMBER' as const, organizationId: MINE, attachToOrganization: false }

	it('turns Admin into Membre, and an Observateur has no Organization nor box', () => {
		expect(joinLinkChoice({ ...base, role: 'ADMIN' }).role).toBe('MEMBER')
		expect(joinLinkChoice({ ...base, role: 'OBSERVER', attachToOrganization: true })).toEqual({
			role: 'OBSERVER',
			organizationId: null,
			attachToOrganization: false,
		})
	})

	it('reopening with the same choices reuses the active link, never a second one', () => {
		const links = [
			{ id: 'revoked', ...base, revokedAt: new Date() },
			{ id: 'other-role', ...base, role: 'EDITOR' as const, revokedAt: null },
			{ id: 'same', ...base, revokedAt: null },
		]
		expect(findReusableJoinLink(links, base)?.id).toBe('same')
		expect(findReusableJoinLink(links, { ...base, attachToOrganization: true })).toBeUndefined()
	})
})
