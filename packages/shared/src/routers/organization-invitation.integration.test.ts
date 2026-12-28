import { and, auth, authMembers, db, eq, organizationInvitations, pool, sessions } from '@faufil/db'
import type { Session, User } from 'better-auth'
import { afterAll, describe, expect, it } from 'vitest'

import {
	addOrganizationMember,
	anonymousCtx,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

describe('organizationInvitation router — cancel', () => {
	it('an Admin can cancel a pending invitation; it disappears from list and its status is CANCELLED', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const caller = createCaller(adminCtx)

		const invitation = await caller.organizationInvitation.create({
			organizationId: org.id,
			email: `invitee-${crypto.randomUUID()}@example.test`,
			role: 'MEMBER',
		})

		await caller.organizationInvitation.cancel({ id: invitation.id })

		const list = await caller.organizationInvitation.list({ organizationId: org.id })
		expect(list.find((i) => i.id === invitation.id)).toBeUndefined()

		const [row] = await db
			.select()
			.from(organizationInvitations)
			.where(eq(organizationInvitations.id, invitation.id))
		expect(row?.status).toBe('CANCELLED')
	})

	it('a Member (not Editor/Admin) cannot cancel an invitation', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)

		const invitation = await adminCaller.organizationInvitation.create({
			organizationId: org.id,
			email: `invitee-${crypto.randomUUID()}@example.test`,
			role: 'MEMBER',
		})

		const { ctx: memberCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(
			org.betterAuthOrganizationId,
			memberCtx.session?.user.id ?? '',
			'MEMBER',
		)

		await expect(
			createCaller(memberCtx).organizationInvitation.cancel({ id: invitation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('cancelling an already-accepted or already-cancelled invitation is rejected', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const caller = createCaller(adminCtx)

		const invitation = await caller.organizationInvitation.create({
			organizationId: org.id,
			email: `invitee-${crypto.randomUUID()}@example.test`,
			role: 'MEMBER',
		})

		await caller.organizationInvitation.cancel({ id: invitation.id })

		await expect(caller.organizationInvitation.cancel({ id: invitation.id })).rejects.toMatchObject(
			{
				code: 'BAD_REQUEST',
			},
		)
	})

	it('a cancelled invitation can no longer be accepted or declined (dead link)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)

		// The invitee already has a real account (existingUser branch of
		// `create` — no shell account involved) so accept/decline can be
		// exercised directly, matching operationInvitation's own precedent.
		const { ctx: inviteeCtx, userId: inviteeUserId } = await signUpAndAuthenticate()
		const inviteeEmail = inviteeCtx.session?.user.email ?? ''

		const invitation = await adminCaller.organizationInvitation.create({
			organizationId: org.id,
			email: inviteeEmail,
			role: 'MEMBER',
		})

		await adminCaller.organizationInvitation.cancel({ id: invitation.id })

		const inviteeCaller = createCaller(inviteeCtx)
		await expect(
			inviteeCaller.organizationInvitation.accept({ id: invitation.id }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		await expect(
			inviteeCaller.organizationInvitation.decline({ id: invitation.id }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })

		// The public accept/decline page also reads it as no longer PENDING.
		const fetched = await inviteeCaller.organizationInvitation.get({ id: invitation.id })
		expect(fetched?.status).toBe('CANCELLED')

		const [member] = await db
			.select()
			.from(authMembers)
			.where(
				and(
					eq(authMembers.organizationId, org.betterAuthOrganizationId),
					eq(authMembers.userId, inviteeUserId),
				),
			)
		expect(member).toBeUndefined()
	})
})

describe('organizationInvitation router', () => {
	it('invites an existing account; accept creates an authMembers row with the invited role, not the default ADMIN', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { ctx: inviteeCtx } = await signUpAndAuthenticate()
		const inviteeEmail = inviteeCtx.session?.user.email
		if (!inviteeEmail) throw new Error('invitee has no email')

		const invitation = await createCaller(adminCtx).organizationInvitation.create({
			organizationId: org.id,
			email: inviteeEmail,
			role: 'MEMBER',
		})
		expect(invitation.status).toBe('PENDING')

		await createCaller(inviteeCtx).organizationInvitation.accept({ id: invitation.id })

		// This is the regression check for the Better Auth acceptInvitation gap
		// documented in organization-invitation.ts: it only ever writes the
		// built-in `role` column, never `organizationRole`, which would
		// otherwise silently default to 'ADMIN'.
		const members = await createCaller(adminCtx).organizationMember.list({
			organizationId: org.id,
		})
		const inviteeMembership = members.find((m) => m.userEmail === inviteeEmail)
		expect(inviteeMembership?.role).toBe('MEMBER')
	})

	it('rejects create from a plain MEMBER of the Organization (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { userId: memberUserId, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: memberUserId,
			role: 'member',
			organizationRole: 'MEMBER',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})

		await expect(
			createCaller(memberCtx).organizationInvitation.create({
				organizationId: org.id,
				email: `target-${crypto.randomUUID()}@example.test`,
				role: 'MEMBER',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	// The second self-promotion path the audit found: updateRole/remove
	// were tightened to ADMIN-only, but create still let an Editor self-invite
	// (or invite anyone) with role ADMIN and accept their way to Admin.
	it('rejects create with role ADMIN from an Editor (FORBIDDEN), including self-invitation', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { userId: editorUserId, ctx: editorCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, editorUserId, 'EDITOR')
		const editorEmail = editorCtx.session?.user.email
		if (!editorEmail) throw new Error('editor has no email')

		await expect(
			createCaller(editorCtx).organizationInvitation.create({
				organizationId: org.id,
				email: editorEmail,
				role: 'ADMIN',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await expect(
			createCaller(editorCtx).organizationInvitation.create({
				organizationId: org.id,
				email: `target-${crypto.randomUUID()}@example.test`,
				role: 'ADMIN',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const members = await createCaller(adminCtx).organizationMember.list({
			organizationId: org.id,
		})
		expect(members.find((m) => m.userEmail === editorEmail)?.role).toBe('EDITOR')
	})

	it('resend refreshes expiresAt and keeps the invitation PENDING', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const invitation = await createCaller(adminCtx).organizationInvitation.create({
			organizationId: org.id,
			email: `resend-${crypto.randomUUID()}@example.test`,
			role: 'MEMBER',
		})

		const resent = await createCaller(adminCtx).organizationInvitation.resend({
			id: invitation.id,
		})
		expect(resent.status).toBe('PENDING')
		expect(resent.expiresAt.getTime()).toBeGreaterThanOrEqual(invitation.expiresAt.getTime())
	})

	it('rejects accept from a user whose email does not match the invitation (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { ctx: inviteeCtx } = await signUpAndAuthenticate()
		const inviteeEmail = inviteeCtx.session?.user.email
		if (!inviteeEmail) throw new Error('invitee has no email')
		const invitation = await createCaller(adminCtx).organizationInvitation.create({
			organizationId: org.id,
			email: inviteeEmail,
			role: 'MEMBER',
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).organizationInvitation.accept({ id: invitation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('decline marks the invitation DECLINED without creating a membership', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { ctx: inviteeCtx } = await signUpAndAuthenticate()
		const inviteeEmail = inviteeCtx.session?.user.email
		if (!inviteeEmail) throw new Error('invitee has no email')
		const invitation = await createCaller(adminCtx).organizationInvitation.create({
			organizationId: org.id,
			email: inviteeEmail,
			role: 'MEMBER',
		})

		await createCaller(inviteeCtx).organizationInvitation.decline({ id: invitation.id })

		const details = await createCaller(anonymousCtx).organizationInvitation.get({
			id: invitation.id,
		})
		expect(details?.status).toBe('DECLINED')
		const members = await createCaller(adminCtx).organizationMember.list({
			organizationId: org.id,
		})
		expect(members.map((m) => m.userEmail)).not.toContain(inviteeEmail)
	})
})
