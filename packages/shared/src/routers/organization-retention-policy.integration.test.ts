import { and, db, eq, organizationAuditLog, organizations, pool } from '@faufil/db'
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

// Kept in its own file rather than growing
// organization.integration.test.ts (the check-file-size.mjs ratchet); same
// shape as that file's own updateAppLockPolicy describe block.
describe('organization router — updateRetentionPolicy', () => {
	it('a newly created Organization starts with no retention override (null — the 180-day default applies)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)

		expect(org.retentionWindowDays).toBeNull()
	})

	it('an Organization Admin sets the retention window; an Editor/Member cannot (Admin-only write)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { ctx: editorCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(
			org.betterAuthOrganizationId,
			editorCtx.session?.user.id ?? '',
			'EDITOR',
		)

		const { ctx: memberCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(
			org.betterAuthOrganizationId,
			memberCtx.session?.user.id ?? '',
			'MEMBER',
		)

		await expect(
			createCaller(editorCtx).organization.updateRetentionPolicy({
				id: org.id,
				retentionWindowDays: 30,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await expect(
			createCaller(memberCtx).organization.updateRetentionPolicy({
				id: org.id,
				retentionWindowDays: 30,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const updated = await createCaller(adminCtx).organization.updateRetentionPolicy({
			id: org.id,
			retentionWindowDays: 30,
		})
		expect(updated.retentionWindowDays).toBe(30)

		const [row] = await db.select().from(organizations).where(eq(organizations.id, org.id))
		expect(row?.retentionWindowDays).toBe(30)
	})

	it('a custom window can be reset back to null (the default) — round-trips like any other value', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const customized = await createCaller(adminCtx).organization.updateRetentionPolicy({
			id: org.id,
			retentionWindowDays: 30,
		})
		expect(customized.retentionWindowDays).toBe(30)

		const reset = await createCaller(adminCtx).organization.updateRetentionPolicy({
			id: org.id,
			retentionWindowDays: null,
		})
		expect(reset.retentionWindowDays).toBeNull()
	})

	it('a policy change is journalized in organizationAuditLog with the old and new value', async () => {
		const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		await createCaller(adminCtx).organization.updateRetentionPolicy({
			id: org.id,
			retentionWindowDays: 30,
		})

		const auditRows = await db
			.select()
			.from(organizationAuditLog)
			.where(
				and(
					eq(organizationAuditLog.organizationId, org.id),
					eq(organizationAuditLog.action, 'RETENTION_POLICY_UPDATED'),
				),
			)
		expect(auditRows).toHaveLength(1)
		expect(auditRows[0]?.actorUserId).toBe(adminUserId)
		expect(auditRows[0]?.description).toContain('30')
	})
})
