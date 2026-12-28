import { authMembers, db, operationOrganizations, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('requireJoinLinkListConditions (operationJoinLink.list guard)', () => {
	// The escalation chain the audit proved: operation.list leaks operationIds
	// to any logged-in account, operationJoinLink.list then handed over the id
	// that *is* the join secret, and join asks for nothing else. This closes
	// the middle step: a caller with no operationMembers row for the target
	// Operation at all gets FORBIDDEN from list.
	it('list refuses a caller with no membership in the Operation, but a link id obtained another way still joins unchanged', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Join Link List Guard Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
		})

		const { ctx: outsiderCtx, userId: outsiderUserId } = await signUpAndAuthenticate()
		await expect(
			createCaller(outsiderCtx).operationJoinLink.list({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		// The chain's last link (`get` + `join`) is deliberately unchanged: an
		// id obtained some other way (not discovered via `list`) still works.
		const preview = await createCaller(outsiderCtx).operationJoinLink.get({ id: link.id })
		expect(preview?.operationName).toBe('Join Link List Guard Op')
		await createCaller(outsiderCtx).operationJoinLink.join({ id: link.id })
		const members = await createCaller(adminCtx).operationMember.list({
			operationId: operation.id,
		})
		expect(members.map((m) => m.userId)).toContain(outsiderUserId)
	})

	// A plain MEMBER is a real Operation member (unlike the outsider above) but
	// carries no management right — same public list must require as create/
	// revoke (requireCanManageOperationMember), not mere Operation membership.
	it('list refuses a non-manager Operation member (MEMBER role)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Join Link List Non Manager Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
		})

		// selfPromote requires an Organization Role of Admin/Editor to grant
		// *any* Operation Role, including a weaker one — EDITOR here is the
		// Organization Role needed to self-promote, distinct from the MEMBER
		// Operation Role actually being tested below.
		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: memberUserId,
			role: 'member',
			organizationRole: 'EDITOR',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})
		await createCaller(memberCtx).operationMember.selfPromote({
			operationId: operation.id,
			organizationId: org.id,
			role: 'MEMBER',
		})

		await expect(
			createCaller(memberCtx).operationJoinLink.list({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	// Same per-Organization scope as create/revoke: an Editor of one
	// participating Organization must not see another's link secrets.
	it("an Editor's list is scoped to their own Organization, never another participating one's", async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Join Link List Editor Scope Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const ownLink = await createCaller(ownerCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
		})

		const { ctx: otherOwnerCtx } = await signUpAndAuthenticate()
		const otherOrg = await createOrganizationAs(otherOwnerCtx)
		await db.insert(operationOrganizations).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			organizationId: otherOrg.id,
		})
		// The Operation's own Admin creates the second Organization's link —
		// otherOwnerCtx merely owns otherOrg, with no operationMembers row of
		// their own on this Operation (participation alone doesn't grant one).
		const otherLink = await createCaller(ownerCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: otherOrg.id,
		})

		const { ctx: editorCtx, userId: editorUserId } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: editorUserId,
			role: 'member',
			organizationRole: 'EDITOR',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})
		await createCaller(editorCtx).operationMember.selfPromote({
			operationId: operation.id,
			organizationId: org.id,
			role: 'EDITOR',
		})

		const visible = await createCaller(editorCtx).operationJoinLink.list({
			operationId: operation.id,
		})
		expect(visible.map((l) => l.id)).toContain(ownLink.id)
		expect(visible.map((l) => l.id)).not.toContain(otherLink.id)

		// The Operation's own Admin is unrestricted and sees both.
		const asAdmin = await createCaller(ownerCtx).operationJoinLink.list({
			operationId: operation.id,
		})
		expect(asAdmin.map((l) => l.id)).toEqual(expect.arrayContaining([ownLink.id, otherLink.id]))
	})
})
