// The fiche of one person in the Instance administration: their Organisations with their logo,
// their Operations with the Organisation owning each, an empty fiche.
import {
	and,
	db,
	eq,
	instanceManagers,
	operationMembers,
	operationOrganizations,
	organizations,
	pool,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { findInstanceUserDetail } from './instance-user-detail'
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

describe('findInstanceUserDetail', () => {
	it('says whether the person is an Instance Manager', async () => {
		const { userId } = await signUpAndAuthenticate()
		expect(await findInstanceUserDetail(userId)).toMatchObject({ isInstanceManager: false })
		await db.insert(instanceManagers).values({ userId })
		expect(await findInstanceUserDetail(userId)).toMatchObject({
			isInstanceManager: true,
			isAgent: false,
		})
	})

	it('an empty fiche: no Organisation, no Operation, no device', async () => {
		const { userId } = await signUpAndAuthenticate()
		expect(await findInstanceUserDetail(userId)).toMatchObject({
			organizations: [],
			operations: [],
			devices: [],
		})
	})

	it('the logo of each Organisation and the owner of each Operation, null once dissolved', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId })
		const org = await createOrganizationAs(ctx)
		await db
			.update(organizations)
			.set({ name: 'Secours du Val', logoUrl: 'https://exemple.org/logo.png' })
			.where(eq(organizations.id, org.id))
		const owned = await createOperationWithAssetAs(ctx, org.id)

		// An Operation owned by another Organisation, shared with this one, where the person
		// takes part on behalf of this one. Deleting its owner keeps it, with no owner.
		const { ctx: hostCtx } = await signUpAndAuthenticate()
		const host = await createOrganizationAs(hostCtx)
		const orphan = await createOperationWithAssetAs(hostCtx, host.id)
		await db.insert(operationOrganizations).values({
			id: crypto.randomUUID(),
			operationId: orphan.operation.id,
			organizationId: org.id,
		})
		await addOrganizationMember(host.betterAuthOrganizationId, userId, 'MEMBER')
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: orphan.operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await createCaller(hostCtx).organization.delete({ id: host.id })
		const [emptied] = await db.select().from(organizations).where(eq(organizations.id, host.id))
		expect(emptied).toBeDefined()
		expect(emptied?.deletedAt).not.toBeNull()
		const [stillIn] = await db
			.select()
			.from(operationMembers)
			.where(
				and(
					eq(operationMembers.operationId, orphan.operation.id),
					eq(operationMembers.userId, userId),
				),
			)
		expect(stillIn).toBeDefined()

		// Through the router, so its output schema keeps every field.
		const detail = await createCaller(ctx).instanceAdmin.getUser({ userId })
		expect(detail?.organizations).toEqual([
			{
				id: org.id,
				name: 'Secours du Val',
				tag: org.tag,
				logoUrl: 'https://exemple.org/logo.png',
				role: 'ADMIN',
			},
		])
		const operation = (id: string) => detail?.operations.find((entry) => entry.id === id)
		expect(operation(owned.operation.id)?.owningOrganization).toEqual({
			id: org.id,
			name: 'Secours du Val',
			tag: org.tag,
			logoUrl: 'https://exemple.org/logo.png',
		})
		expect(operation(orphan.operation.id)?.owningOrganization).toBeNull()
	})
})
