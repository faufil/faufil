// What the Organisations list and the fiche of an Organisation carry beyond their counts: the
// logo, the faces of the members, its state, and « Moyens à jour » per owned Operation.
import {
	agents,
	assetPositions,
	authMembers,
	db,
	eq,
	operations,
	organizations,
	pool,
	users,
} from '@faufil/db'
import { serverConfig } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { listOrganizationAdoption } from './instance-organization-adoption'
import { findInstanceOrganizationDetail } from './instance-organizations'
import { countPoolQueries } from './testing/count-pool-queries'
import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const ownPhoto = () => `${serverConfig().apiBaseUrl}/api/uploads/files/${crypto.randomUUID()}.webp`

async function rowFor(organizationId: string) {
	const row = (await listOrganizationAdoption({ sort: 'risk' })).find(
		(candidate) => candidate.id === organizationId,
	)
	if (!row) throw new Error(`no row for organization ${organizationId}`)
	return row
}

async function memberOf(betterAuthOrganizationId: string, name: string, image: string | null) {
	const { userId } = await signUpAndAuthenticate()
	await db.update(users).set({ name, image }).where(eq(users.id, userId))
	await addOrganizationMember(betterAuthOrganizationId, userId, 'MEMBER')
	return userId
}

describe('Organisations list: logo and faces of the members', () => {
	it('an Organisation without logo carries null, one with a logo its address', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		expect((await rowFor(org.id)).logoUrl).toBeNull()

		const logoUrl = 'https://exemple.org/logo.png'
		await db.update(organizations).set({ logoUrl }).where(eq(organizations.id, org.id))
		expect((await rowFor(org.id)).logoUrl).toBe(logoUrl)
	})

	it('three faces at most, a real photo first, an Agent counted but never shown', async () => {
		const { userId: ownerId, ctx } = await signUpAndAuthenticate()
		await db
			.update(users)
			.set({ name: 'Albane Créatrice', image: null })
			.where(eq(users.id, ownerId))
		const org = await createOrganizationAs(ctx)
		const external = await memberOf(
			org.betterAuthOrganizationId,
			'Aline Externe',
			'https://exemple.org/a.png',
		)
		const photo = ownPhoto()
		const withPhoto = await memberOf(org.betterAuthOrganizationId, 'Zoé Photo', photo)
		const agent = await memberOf(org.betterAuthOrganizationId, 'Agent Aaron', ownPhoto())
		await db.insert(agents).values({ userId: agent })
		await memberOf(org.betterAuthOrganizationId, 'Bruno Sans', null)

		const row = await rowFor(org.id)
		expect(row.memberCount).toBe(5)
		expect(row.members).toHaveLength(3)
		expect(row.members[0]).toEqual({ id: withPhoto, name: 'Zoé Photo', image: photo })
		expect(row.members.map((person) => person.id)).not.toContain(agent)
		// The outside address does not pass ahead of the people without a photo, and is served null.
		expect(row.members.map((person) => person.name)).toEqual([
			'Zoé Photo',
			'Albane Créatrice',
			'Aline Externe',
		])
		expect(row.members.find((person) => person.id === external)?.image).toBeNull()
	})

	it('an Organisation without member lists no face', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		await db.delete(authMembers).where(eq(authMembers.organizationId, org.betterAuthOrganizationId))

		expect(await rowFor(org.id)).toMatchObject({ memberCount: 0, members: [] })
	})

	it('issues the same number of queries whatever the number of Organisations', async () => {
		const before = await countPoolQueries(() => listOrganizationAdoption({ sort: 'risk' }))
		for (let index = 0; index < 3; index++) {
			const { ctx } = await signUpAndAuthenticate()
			await createOrganizationAs(ctx)
		}
		const after = await countPoolQueries(() => listOrganizationAdoption({ sort: 'risk' }))
		expect(after).toBe(before)
	})
})

describe('Organisation fiche: logo, state and Moyens à jour per Operation', () => {
	it('carries the same state and last activity as its row in the list', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const logoUrl = 'https://exemple.org/fiche.png'
		await db.update(organizations).set({ logoUrl }).where(eq(organizations.id, org.id))
		await createCaller(ctx).operation.create({
			name: 'Préparation',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const detail = await findInstanceOrganizationDetail(org.id)
		const row = await rowFor(org.id)
		expect(detail).toMatchObject({
			logoUrl,
			health: row.health,
			state: row.state,
			lastActivityAt: row.lastActivityAt,
		})
	})

	it('counts the fresh Moyens of an open Operation, null for one that is not open', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const preparing = await createCaller(ctx).operation.create({
			name: 'Pas encore ouverte',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await db.update(operations).set({ status: 'ACTIVE' }).where(eq(operations.id, operation.id))
		await db.insert(assetPositions).values({
			assetId: asset.id,
			operationId: operation.id,
			lat: 45,
			lon: 5,
			accuracy: 10,
			lastCapturedAt: new Date(),
		})

		const detail = await findInstanceOrganizationDetail(org.id)
		const byId = new Map(detail?.operations.map((row) => [row.id, row]))
		expect(byId.get(operation.id)).toMatchObject({ totalAssets: 1, freshAssets: 1 })
		expect(byId.get(preparing.id)).toMatchObject({ totalAssets: null, freshAssets: null })
		expect(detail?.state).toBe('activeInProgress')
	})
})
