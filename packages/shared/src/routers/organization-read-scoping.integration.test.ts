import { authMembers, db, eq, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// An admin, a plain member, a stranger and a removed member of one Organization.
async function setup() {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { userId: memberId, ctx: memberCtx } = await signUpAndAuthenticate()
	await addOrganizationMember(org.betterAuthOrganizationId, memberId, 'MEMBER')
	const { ctx: strangerCtx } = await signUpAndAuthenticate()
	const { userId: removedId, ctx: removedCtx } = await signUpAndAuthenticate()
	await addOrganizationMember(org.betterAuthOrganizationId, removedId, 'MEMBER')
	await db
		.update(authMembers)
		.set({ membershipStatus: 'REMOVED' })
		.where(eq(authMembers.userId, removedId))
	return { adminCtx, org, memberCtx, strangerCtx, removedCtx }
}

describe('Organization read scoping', () => {
	it('organizationInvitation.list: Admin and Éditeur only, FORBIDDEN to a plain member, non-members and removed members, NOT_FOUND for an unknown id', async () => {
		const { adminCtx, org, memberCtx, strangerCtx, removedCtx } = await setup()
		const list = (ctx: typeof adminCtx, organizationId: string) =>
			createCaller(ctx).organizationInvitation.list({ organizationId })

		await expect(list(memberCtx, org.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(list(strangerCtx, org.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(list(removedCtx, org.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(list(adminCtx, crypto.randomUUID())).rejects.toMatchObject({
			code: 'NOT_FOUND',
		})
	})

	it('organizationMember.list: any active member, FORBIDDEN to non-members and removed members, NOT_FOUND for an unknown id', async () => {
		const { adminCtx, org, memberCtx, strangerCtx, removedCtx } = await setup()
		const list = (ctx: typeof adminCtx, organizationId: string) =>
			createCaller(ctx).organizationMember.list({ organizationId })

		expect(await list(memberCtx, org.id)).toHaveLength(2)
		await expect(list(strangerCtx, org.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(list(removedCtx, org.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(list(adminCtx, crypto.randomUUID())).rejects.toMatchObject({
			code: 'NOT_FOUND',
		})
	})

	it('organization.get gives the fiche (myRole: null) to a member of an Operation the Organization owns, not of one it only participates in', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const ownerOrg = await createOrganizationAs(ownerCtx)
		const { ctx: otherCtx } = await signUpAndAuthenticate()
		const otherOrg = await createOrganizationAs(otherCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Owned Op',
			owningOrganizationId: ownerOrg.id,
			type: 'REAL',
		})

		// Multi-organisation / public-link Observer: not a member of ownerOrg.
		const { userId: guestId, ctx: guestCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: guestId,
			organizationId: otherOrg.id,
			role: 'OBSERVER',
		})
		const asGuest = await createCaller(guestCtx).organization.get({ id: ownerOrg.id })
		expect(asGuest?.id).toBe(ownerOrg.id)
		expect(asGuest?.myRole).toBeNull()

		// otherOrg only participates in the Operation, and the guest is not its member.
		expect(await createCaller(guestCtx).organization.get({ id: otherOrg.id })).toBeNull()
	})
})
