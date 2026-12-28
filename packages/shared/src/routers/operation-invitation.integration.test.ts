import { and, auth, authMembers, db, eq, pool, sessions } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	anonymousCtx,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

import type { Session, User } from 'better-auth'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

describe('operationInvitation router', () => {
	it('invites an existing account, who must explicitly accept before becoming a member', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Invite Existing Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: inviteeCtx } = await signUpAndAuthenticate()
		const inviteeEmail = inviteeCtx.session?.user.email
		if (!inviteeEmail) throw new Error('invitee has no email')

		const invitation = await createCaller(adminCtx).operationInvitation.create({
			operationId: operation.id,
			email: inviteeEmail,
			role: 'EDITOR',
			organizationId: org.id,
		})
		expect(invitation.status).toBe('PENDING')

		// Not a member yet — consent hasn't happened.
		const membersBeforeAccept = await createCaller(adminCtx).operationMember.list({
			operationId: operation.id,
		})
		expect(membersBeforeAccept.map((m) => m.userEmail)).not.toContain(inviteeEmail)

		await createCaller(inviteeCtx).operationInvitation.accept({ id: invitation.id })

		const membersAfterAccept = await createCaller(adminCtx).operationMember.list({
			operationId: operation.id,
		})
		const inviteeMembership = membersAfterAccept.find((m) => m.userEmail === inviteeEmail)
		expect(inviteeMembership).toMatchObject({ role: 'EDITOR', organizationId: org.id })
	})

	// ACTEUR is a valid Operation Invitation role (org-scoped like EDITOR/MEMBER).
	it('accepts an Operation Invitation with the ACTEUR role', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Acteur Invite Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const { ctx: inviteeCtx } = await signUpAndAuthenticate()
		const inviteeEmail = inviteeCtx.session?.user.email
		if (!inviteeEmail) throw new Error('invitee has no email')

		const invitation = await createCaller(adminCtx).operationInvitation.create({
			operationId: operation.id,
			email: inviteeEmail,
			role: 'ACTEUR',
			organizationId: org.id,
		})
		expect(invitation.role).toBe('ACTEUR')
	})

	it('resend refreshes expiresAt and keeps the invitation PENDING', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Resend Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const invitation = await createCaller(adminCtx).operationInvitation.create({
			operationId: operation.id,
			email: `resend-${crypto.randomUUID()}@example.test`,
			role: 'MEMBER',
			organizationId: org.id,
		})

		const resent = await createCaller(adminCtx).operationInvitation.resend({ id: invitation.id })
		expect(resent.status).toBe('PENDING')
		expect(resent.expiresAt.getTime()).toBeGreaterThanOrEqual(invitation.expiresAt.getTime())
	})

	it('rejects resend from a caller with no Operation Role at all (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Resend Forbidden Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const invitation = await createCaller(adminCtx).operationInvitation.create({
			operationId: operation.id,
			email: `resend-forbidden-${crypto.randomUUID()}@example.test`,
			role: 'MEMBER',
			organizationId: org.id,
		})

		const { ctx: outsiderCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(outsiderCtx).operationInvitation.resend({ id: invitation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('rejects accept/decline from a user whose email does not match the invitation (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Email Mismatch Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: inviteeCtx } = await signUpAndAuthenticate()
		const inviteeEmail = inviteeCtx.session?.user.email
		if (!inviteeEmail) throw new Error('invitee has no email')
		const invitation = await createCaller(adminCtx).operationInvitation.create({
			operationId: operation.id,
			email: inviteeEmail,
			role: 'OBSERVER',
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).operationInvitation.accept({ id: invitation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('decline marks the invitation DECLINED without creating a membership', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Decline Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: inviteeCtx } = await signUpAndAuthenticate()
		const inviteeEmail = inviteeCtx.session?.user.email
		if (!inviteeEmail) throw new Error('invitee has no email')
		const invitation = await createCaller(adminCtx).operationInvitation.create({
			operationId: operation.id,
			email: inviteeEmail,
			role: 'OBSERVER',
		})

		await createCaller(inviteeCtx).operationInvitation.decline({ id: invitation.id })

		const details = await createCaller(anonymousCtx).operationInvitation.get({ id: invitation.id })
		expect(details?.status).toBe('DECLINED')
		const members = await createCaller(adminCtx).operationMember.list({ operationId: operation.id })
		expect(members.map((m) => m.userEmail)).not.toContain(inviteeEmail)
	})

	it('an Editor can only invite for their own organization, never with the Admin role', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Editor Invite Scope Op',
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

		const { ctx: targetCtx } = await signUpAndAuthenticate()
		const targetEmail = targetCtx.session?.user.email
		if (!targetEmail) throw new Error('target has no email')

		// Editor tries to grant Admin — forbidden regardless of org match.
		await expect(
			createCaller(editorCtx).operationInvitation.create({
				operationId: operation.id,
				email: targetEmail,
				role: 'ADMIN',
				organizationId: org.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		// Editor invites within their own org, non-Admin role — allowed.
		const invitation = await createCaller(editorCtx).operationInvitation.create({
			operationId: operation.id,
			email: targetEmail,
			role: 'MEMBER',
			organizationId: org.id,
		})
		expect(invitation.role).toBe('MEMBER')
	})

	it('attachToOrganization also grants Organization membership on accept', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Attach Org Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: inviteeCtx } = await signUpAndAuthenticate()
		const inviteeEmail = inviteeCtx.session?.user.email
		if (!inviteeEmail) throw new Error('invitee has no email')

		const invitation = await createCaller(adminCtx).operationInvitation.create({
			operationId: operation.id,
			email: inviteeEmail,
			role: 'MEMBER',
			organizationId: org.id,
			attachToOrganization: true,
		})
		await createCaller(inviteeCtx).operationInvitation.accept({ id: invitation.id })

		const orgList = await createCaller(inviteeCtx).organization.list()
		expect(orgList.map((o) => o.id)).toContain(org.id)
	})

	// The read-scoping floor: `list` used to be readable (pending
	// invitees' emails included) by any logged-in caller who merely knew an
	// operationId, no relationship to the Operation required.
	it('list rejects a caller with no membership on the Operation', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Invitation List Authz Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).operationInvitation.list({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
