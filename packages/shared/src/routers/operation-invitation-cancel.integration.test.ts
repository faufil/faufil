import { db, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function operationWithInvitation(inviteeEmail: string) {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const operation = await createCaller(adminCtx).operation.create({
		name: 'Cancel Invitation Op',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	const invitation = await createCaller(adminCtx).operationInvitation.create({
		operationId: operation.id,
		email: inviteeEmail,
		role: 'MEMBER',
		organizationId: org.id,
	})
	return { adminCtx, operation, invitation }
}

describe('operationInvitation.cancel', () => {
	it('a cancelled invitation leaves the list and can no longer be accepted or resent', async () => {
		const { ctx: inviteeCtx } = await signUpAndAuthenticate()
		const inviteeEmail = inviteeCtx.session?.user.email
		if (!inviteeEmail) throw new Error('invitee has no email')
		const { adminCtx, operation, invitation } = await operationWithInvitation(inviteeEmail)

		await createCaller(adminCtx).operationInvitation.cancel({ id: invitation.id })

		const pending = await createCaller(adminCtx).operationInvitation.list({
			operationId: operation.id,
		})
		expect(pending.map((row) => row.id)).not.toContain(invitation.id)
		await expect(
			createCaller(inviteeCtx).operationInvitation.accept({ id: invitation.id }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		await expect(
			createCaller(adminCtx).operationInvitation.resend({ id: invitation.id }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		await expect(
			createCaller(adminCtx).operationInvitation.cancel({ id: invitation.id }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })

		const details = await createCaller(inviteeCtx).operationInvitation.get({ id: invitation.id })
		expect(details?.status).toBe('CANCELLED')
	})

	it("an Éditeur cannot cancel another Organization's invitation", async () => {
		const { adminCtx, operation, invitation } = await operationWithInvitation(
			`cancel-${crypto.randomUUID()}@example.test`,
		)
		const otherOrg = await createOrganizationAs(adminCtx)
		const { ctx: editorCtx, userId: editorId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: editorId,
			organizationId: otherOrg.id,
			role: 'EDITOR',
		})

		await expect(
			createCaller(editorCtx).operationInvitation.cancel({ id: invitation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const pending = await createCaller(adminCtx).operationInvitation.list({
			operationId: operation.id,
		})
		expect(pending.map((row) => row.id)).toContain(invitation.id)
	})
})
