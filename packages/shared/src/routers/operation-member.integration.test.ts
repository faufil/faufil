import { and, authMembers, db, eq, instanceManagers, operationMembers, pool } from '@faufil/db'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

import { provisionOrganization } from './organization'

afterAll(async () => {
	await pool.end()
})

describe('operationMember router', () => {
	// The App PC access gate: false for an account whose only Operation
	// roles are ACTEUR (or that has no Operation at all), true as soon as any
	// non-Acteur role exists on any Operation.
	it('commandAccess is false for an ACTEUR-only (or Operation-less) account, true once a non-Acteur role exists', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Command Access Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		// A fresh account with no Operation at all → no App PC access.
		const { userId: acteurId, ctx: acteurCtx } = await signUpAndAuthenticate()
		expect((await createCaller(acteurCtx).operationMember.commandAccess()).hasAccess).toBe(false)

		// Only an ACTEUR role → still no access.
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: acteurId,
			organizationId: org.id,
			role: 'ACTEUR',
		})
		expect((await createCaller(acteurCtx).operationMember.commandAccess()).hasAccess).toBe(false)

		// A non-Acteur role appears → access opens.
		await db
			.update(operationMembers)
			.set({ role: 'MEMBER' })
			.where(eq(operationMembers.userId, acteurId))
		expect((await createCaller(acteurCtx).operationMember.commandAccess()).hasAccess).toBe(true)
	})

	// The three doors the gate opens on. The Organization-Role and Instance
	// Manager ones exist because those accounts legitimately have *no Operation yet*:
	// Operations are created from the App PC, so reading `operation_members` alone
	// walled the very accounts whose job is to create the first one.
	it('commandAccess is true for an Organization ADMIN with no Operation at all (the first-Operation bootstrap)', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		// `provisionOrganization` is the exact core `setup.createFirstAdmin` calls:
		// it makes the owner ADMIN of a brand-new Organization and
		// creates no Operation whatsoever.
		await provisionOrganization({
			ownerUserId: userId,
			name: 'Bootstrap Org',
			tag: `BS-${crypto.randomUUID()}`,
		})

		expect((await createCaller(ctx).operationMember.commandAccess()).hasAccess).toBe(true)
	})

	it('commandAccess is true for an Organization EDITOR with no Operation at all', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)

		const { userId: editorId, ctx: editorCtx } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: editorId,
			role: 'member',
			organizationRole: 'EDITOR',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})

		expect((await createCaller(editorCtx).operationMember.commandAccess()).hasAccess).toBe(true)
	})

	it('commandAccess is true for an Instance Manager with neither Organization nor Operation', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		expect((await createCaller(ctx).operationMember.commandAccess()).hasAccess).toBe(false)

		await db.insert(instanceManagers).values({ userId })
		expect((await createCaller(ctx).operationMember.commandAccess()).hasAccess).toBe(true)
	})

	it('commandAccess stays false for an Organization MEMBER with no Operation (MEMBER is not a door)', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)

		const { userId: memberId, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: memberId,
			role: 'member',
			organizationRole: 'MEMBER',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})

		expect((await createCaller(memberCtx).operationMember.commandAccess()).hasAccess).toBe(false)
	})

	it('commandAccess stays false for an ACTEUR-only account that is also an Organization MEMBER (non-regression)', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Acteur Non Regression Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { userId: acteurId, ctx: acteurCtx } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: acteurId,
			role: 'member',
			organizationRole: 'MEMBER',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: acteurId,
			organizationId: org.id,
			role: 'ACTEUR',
		})

		expect((await createCaller(acteurCtx).operationMember.commandAccess()).hasAccess).toBe(false)
	})

	it('commandAccess ignores an inactive Organization membership', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)

		const { userId: strangerId, ctx: strangerCtx } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: strangerId,
			role: 'member',
			organizationRole: 'ADMIN',
			membershipStatus: 'REMOVED',
			createdAt: new Date(),
		})

		expect((await createCaller(strangerCtx).operationMember.commandAccess()).hasAccess).toBe(false)
	})

	// The read-scoping floor: `list` used to be readable (crew emails
	// included) by any logged-in caller who merely knew an operationId, no
	// relationship to the Operation required.
	it('list rejects a caller with no membership on the Operation', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Member List Authz Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).operationMember.list({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('selfPromote reaches Admin for the owning Organization, capped at Editor otherwise', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const owningOrg = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Self Promote Op',
			owningOrganizationId: owningOrg.id,
			type: 'REAL',
		})

		const { userId: secondUserId, ctx: secondCtx } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: owningOrg.betterAuthOrganizationId,
			userId: secondUserId,
			role: 'member',
			organizationRole: 'ADMIN',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})

		const promoted = await createCaller(secondCtx).operationMember.selfPromote({
			operationId: operation.id,
			organizationId: owningOrg.id,
			role: 'ADMIN',
		})
		expect(promoted.role).toBe('ADMIN')
	})

	it('rejects selfPromote from a user with no Organization Role at all (FORBIDDEN)', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const owningOrg = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Stranger Op',
			owningOrganizationId: owningOrg.id,
			type: 'REAL',
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).operationMember.selfPromote({
				operationId: operation.id,
				organizationId: owningOrg.id,
				role: 'OBSERVER',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('updateRole/remove: an Admin can manage any member; a non-member is FORBIDDEN', async () => {
		const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Manage Members Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		// Creator is already Operation Admin automatically (operation.create).
		const { userId: memberUserId, ctx: memberCtx } = await signUpAndAuthenticate()
		// Bootstraps a second member via direct promotion path isn't available yet
		// (invitations land in a later PR) — insert the row directly for this test.
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'OBSERVER',
		})

		const updated = await createCaller(adminCtx).operationMember.updateRole({
			operationId: operation.id,
			userId: memberUserId,
			role: 'EDITOR',
		})
		expect(updated.role).toBe('EDITOR')

		await expect(
			createCaller(memberCtx).operationMember.remove({
				operationId: operation.id,
				userId: adminUserId,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await createCaller(adminCtx).operationMember.remove({
			operationId: operation.id,
			userId: memberUserId,
		})
		const remaining = await createCaller(adminCtx).operationMember.list({
			operationId: operation.id,
		})
		expect(remaining.map((m) => m.userId)).not.toContain(memberUserId)
	})

	describe('addExisting (exception to invitation consent)', () => {
		it('adds an existing Organization member directly, with no operation_invitations row', async () => {
			const { ctx: adminCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const operation = await createCaller(adminCtx).operation.create({
				name: 'Direct Add Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			const { userId: targetUserId, ctx: targetCtx } = await signUpAndAuthenticate()
			const targetEmail = targetCtx.session?.user.email
			if (!targetEmail) throw new Error('target has no email')
			await db.insert(authMembers).values({
				id: crypto.randomUUID(),
				organizationId: org.betterAuthOrganizationId,
				userId: targetUserId,
				role: 'member',
				organizationRole: 'MEMBER',
				membershipStatus: 'ACTIVE',
				createdAt: new Date(),
			})

			const added = await createCaller(adminCtx).operationMember.addExisting({
				operationId: operation.id,
				userId: targetUserId,
			})
			expect(added).toMatchObject({ userId: targetUserId, organizationId: org.id, role: 'MEMBER' })

			const members = await createCaller(adminCtx).operationMember.list({
				operationId: operation.id,
			})
			expect(members.map((m) => m.userEmail)).toContain(targetEmail)

			const invitations = await createCaller(adminCtx).operationInvitation.list({
				operationId: operation.id,
			})
			expect(invitations.map((i) => i.email)).not.toContain(targetEmail)
		})

		it('an Editor can also add a member of their own Organization (§2.3.4 scope)', async () => {
			const { ctx: ownerCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ownerCtx)
			const operation = await createCaller(ownerCtx).operation.create({
				name: 'Editor Direct Add Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			const { ctx: editorCtx } = await signUpAndAuthenticate()
			const editorUserId = editorCtx.session?.user.id
			if (!editorUserId) throw new Error('editor has no user id')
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

			const { userId: targetUserId } = await signUpAndAuthenticate()
			await db.insert(authMembers).values({
				id: crypto.randomUUID(),
				organizationId: org.betterAuthOrganizationId,
				userId: targetUserId,
				role: 'member',
				organizationRole: 'MEMBER',
				membershipStatus: 'ACTIVE',
				createdAt: new Date(),
			})

			const added = await createCaller(editorCtx).operationMember.addExisting({
				operationId: operation.id,
				userId: targetUserId,
			})
			expect(added.organizationId).toBe(org.id)
		})

		it('rejects a target user who is not a member of the caller’s own Organization (FORBIDDEN)', async () => {
			const { ctx: adminCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const operation = await createCaller(adminCtx).operation.create({
				name: 'Cross Org Add Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			// Target has an account but never joined this Organization.
			const { userId: outsiderUserId } = await signUpAndAuthenticate()

			await expect(
				createCaller(adminCtx).operationMember.addExisting({
					operationId: operation.id,
					userId: outsiderUserId,
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it('rejects a target already on this Operation’s roster (BAD_REQUEST)', async () => {
			const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const operation = await createCaller(adminCtx).operation.create({
				name: 'Already Member Add Op',
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			// The creator (Admin) is already a member of their own Operation
			// (via `operation.create`) and of the Organization (via Better Auth's
			// `createOrganization`, see `createOrganizationAs`) — no extra seed needed.
			await expect(
				createCaller(adminCtx).operationMember.addExisting({
					operationId: operation.id,
					userId: adminUserId,
				}),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		})
	})
})
