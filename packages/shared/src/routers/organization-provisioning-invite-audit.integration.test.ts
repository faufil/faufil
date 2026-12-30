import { db, eq, instanceAuditLog, instanceManagers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function instanceManagerCaller() {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(instanceManagers).values({ userId })
	return createCaller(ctx)
}

describe('organizationProvisioningInviteRouter, instance registry', () => {
	it('keeps the address of a TRIAL invite out of the instance registry, not of a FREE one', async () => {
		const caller = await instanceManagerCaller()
		const trialEmail = `trial-${crypto.randomUUID()}@example.test`
		const freeEmail = `free-${crypto.randomUUID()}@example.test`
		const trial = await caller.organizationProvisioningInvite.create({
			email: trialEmail,
			tier: 'TRIAL',
		})
		await caller.organizationProvisioningInvite.revoke({ id: trial.id })
		const free = await caller.organizationProvisioningInvite.create({
			email: freeEmail,
			tier: 'FREE',
		})

		const trialRows = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.targetId, trial.id))
		expect(trialRows).toHaveLength(2)
		for (const row of trialRows) expect(row.description).not.toContain(trialEmail)

		const [freeRow] = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.targetId, free.id))
		expect(freeRow?.description).toContain(freeEmail)
	})
})
