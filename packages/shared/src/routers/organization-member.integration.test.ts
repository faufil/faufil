import { and, authMembers, db, eq, pool } from '@faufil/db'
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

describe('organizationMember router', () => {
	// updateRole/remove tightened from EDITOR/ADMIN to ADMIN only: an
	// Editor could otherwise self-promote to Admin or evict the current one.
	it('updateRole/remove: only an ADMIN can manage members; an Editor or a plain MEMBER is FORBIDDEN', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { userId: editorUserId, ctx: editorCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, editorUserId, 'EDITOR')

		const { userId: memberUserId, ctx: memberCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, memberUserId, 'MEMBER')

		await expect(
			createCaller(memberCtx).organizationMember.updateRole({
				organizationId: org.id,
				userId: memberUserId,
				role: 'EDITOR',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		// An Editor is not enough either — this is the audit's core finding: an
		// Editor could previously promote themselves to Admin this way.
		await expect(
			createCaller(editorCtx).organizationMember.updateRole({
				organizationId: org.id,
				userId: editorUserId,
				role: 'ADMIN',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const updated = await createCaller(adminCtx).organizationMember.updateRole({
			organizationId: org.id,
			userId: memberUserId,
			role: 'EDITOR',
		})
		expect(updated).toBeUndefined()
		const afterUpdate = await createCaller(adminCtx).organizationMember.list({
			organizationId: org.id,
		})
		expect(afterUpdate.find((m) => m.userId === memberUserId)?.role).toBe('EDITOR')

		await expect(
			createCaller(editorCtx).organizationMember.remove({
				organizationId: org.id,
				userId: memberUserId,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	// The audit's three-in-one scenario: an Editor can neither
	// self-promote, nor raise the Organization's Tier, nor delete the
	// Organization.
	it('an Editor can neither self-promote, nor raise the Tier, nor delete the Organization', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { userId: editorUserId, ctx: editorCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, editorUserId, 'EDITOR')
		const editorCaller = createCaller(editorCtx)

		await expect(
			editorCaller.organizationMember.updateRole({
				organizationId: org.id,
				userId: editorUserId,
				role: 'ADMIN',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		// `tier` is no longer part of the input schema at all — a well-behaved
		// client can't even express this. Casting past the type to simulate a
		// client that ignores its own types (or a hand-crafted HTTP request):
		// zod's default `strip` behavior drops the unknown field before the
		// handler ever sees it, so the Tier is left untouched either way.
		const updated = await editorCaller.organization.update({
			id: org.id,
			name: org.name,
			tier: 'PAID',
			// biome-ignore lint/suspicious/noExplicitAny: simulating a client that bypasses its own types
		} as any)
		expect(updated.tier).toBe('FREE')

		await expect(editorCaller.organization.delete({ id: org.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})

	// Mirrors packages/db/src/account-deletion.ts's last-Admin guard
	// at Organization scope: the sole ADMIN of a
	// populated Organization can't be demoted or removed, since nobody would
	// be left able to administer it.
	describe('last-Admin guard', () => {
		it('rejects demoting the sole Admin of a populated Organization', async () => {
			const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)

			const { userId: memberUserId } = await signUpAndAuthenticate()
			await addOrganizationMember(org.betterAuthOrganizationId, memberUserId, 'MEMBER')

			await expect(
				createCaller(adminCtx).organizationMember.updateRole({
					organizationId: org.id,
					userId: adminUserId,
					role: 'EDITOR',
				}),
			).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining(org.name) })
		})

		it('rejects removing the sole Admin of a populated Organization', async () => {
			const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)

			const { userId: memberUserId } = await signUpAndAuthenticate()
			await addOrganizationMember(org.betterAuthOrganizationId, memberUserId, 'MEMBER')

			await expect(
				createCaller(adminCtx).organizationMember.remove({
					organizationId: org.id,
					userId: adminUserId,
				}),
			).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining(org.name) })
		})

		it('allows demoting/removing the sole Admin when they are also the sole member (empty shell, same exemption as deleteUser)', async () => {
			const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)

			await createCaller(adminCtx).organizationMember.remove({
				organizationId: org.id,
				userId: adminUserId,
			})

			const [row] = await db
				.select()
				.from(authMembers)
				.where(
					and(
						eq(authMembers.organizationId, org.betterAuthOrganizationId),
						eq(authMembers.userId, adminUserId),
					),
				)
			expect(row?.membershipStatus).toBe('REMOVED')
		})

		it('allows demoting/removing an Admin when another Admin remains', async () => {
			const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)

			const { userId: secondAdminUserId } = await signUpAndAuthenticate()
			await addOrganizationMember(org.betterAuthOrganizationId, secondAdminUserId, 'ADMIN')

			await createCaller(adminCtx).organizationMember.updateRole({
				organizationId: org.id,
				userId: adminUserId,
				role: 'EDITOR',
			})

			const afterDemote = await createCaller(adminCtx).organizationMember.list({
				organizationId: org.id,
			})
			expect(afterDemote.find((m) => m.userId === adminUserId)?.role).toBe('EDITOR')
		})
	})

	it('remove soft-deletes (membershipStatus REMOVED) and immediately revokes access', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { userId: memberUserId, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: memberUserId,
			role: 'member',
			organizationRole: 'EDITOR',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})

		await createCaller(adminCtx).organizationMember.remove({
			organizationId: org.id,
			userId: memberUserId,
		})

		const remaining = await createCaller(adminCtx).organizationMember.list({
			organizationId: org.id,
		})
		expect(remaining.map((m) => m.userId)).not.toContain(memberUserId)

		// requireOrgRole filters on membershipStatus ACTIVE — a removed member
		// instantly loses write access as well as its list-visibility.
		await expect(
			createCaller(memberCtx).organization.update({ id: org.id, name: 'Should Not Work' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
