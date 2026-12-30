import { db, eq, instanceAuditLog, pool } from '@faufil/db'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { orgInviteRateLimited } from './org-invite'
import { createInvite, post } from './org-invite-test-helpers'

// Initials of 8 random capitals: a derived tag unique to this run on a shared database.
function randomName(): string {
	return Array.from(
		{ length: 8 },
		() => `${String.fromCharCode(65 + Math.floor(Math.random() * 26))}ab`,
	).join(' ')
}

describe('POST /api/org-invite/:id/accept, instance registry of a trial', () => {
	beforeEach(() => orgInviteRateLimited.reset())

	it('never writes the address of a TRIAL invite to the instance registry', async () => {
		const { invite, email } = await createInvite({ tier: 'TRIAL' })
		const res = await post(invite.id, {
			organizationName: randomName(),
			adminName: 'Ada',
			password: 'correct-horse-battery-staple',
			trialConsent: true,
		})
		expect(res.status).toBe(200)
		const rows = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.targetId, invite.id))
		expect(rows.map((r) => r.action).sort()).toEqual([
			'organizationProvisioningInvite.consumed',
			'organizationProvisioningInvite.created',
		])
		for (const row of rows) expect(row.description).not.toContain(email)
	})
})

afterAll(async () => {
	await pool.end()
})
