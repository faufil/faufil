import {
	db,
	logEntries,
	operationOrganizations,
	organizationProvisioningInvites,
	pool,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { findInstanceOrganizationDetail } from './instance-organizations'
import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('findInstanceOrganizationDetail (Organization detail record, structural, unaudited)', () => {
	it('shows the Organization, every active member with their role, the Operations it owns with lastActivityAt, and returns null for an unknown id', async () => {
		const { userId: adminId, ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { userId: memberId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, memberId, 'EDITOR')

		const { operation } = await createOperationWithAssetAs(adminCtx, org.id)

		const record = await findInstanceOrganizationDetail(org.id)
		expect(record).not.toBeNull()
		expect(record).toMatchObject({ id: org.id, name: org.name, tag: org.tag, tier: 'FREE' })
		expect(record?.members).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ userId: adminId, role: 'ADMIN', lastSessionAt: expect.any(Date) }),
				expect.objectContaining({ userId: memberId, role: 'EDITOR' }),
			]),
		)
		expect(record?.operations).toEqual([
			expect.objectContaining({
				id: operation.id,
				status: 'PREPARING',
				operationType: 'REAL',
				memberCount: 1,
			}),
		])
		expect(record?.provisioningInvites).toEqual([])

		expect(await findInstanceOrganizationDetail(crypto.randomUUID())).toBeNull()
	})

	it('only lists Operations this Organization owns, not ones it merely participates in — the Operation listing is the wider, participating-scope view', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const owningOrg = await createOrganizationAs(ownerCtx)
		const { operation } = await createOperationWithAssetAs(ownerCtx, owningOrg.id)

		const { ctx: invitedCtx } = await signUpAndAuthenticate()
		const invitedOrg = await createOrganizationAs(invitedCtx)
		await db.insert(operationOrganizations).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			organizationId: invitedOrg.id,
		})

		const invitedRecord = await findInstanceOrganizationDetail(invitedOrg.id)
		expect(invitedRecord?.operations).toEqual([])

		const owningRecord = await findInstanceOrganizationDetail(owningOrg.id)
		expect(owningRecord?.operations.map((op) => op.id)).toEqual([operation.id])
	})

	it('"dernière activité" on an owned Operation is the same createdAt-of-last-log_entries-row definition as the Operation list, null when there is none', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Org Detail Activity Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const beforeAnyEntry = await findInstanceOrganizationDetail(org.id)
		expect(beforeAnyEntry?.operations[0]?.lastActivityAt).toBeNull()

		const stamp = new Date(Date.now() + 60_000)
		await db.insert(logEntries).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			kind: 'manual',
			content: 'Note de test',
			visibility: 'OPERATION',
			createdAt: stamp,
		})

		const afterEntry = await findInstanceOrganizationDetail(org.id)
		expect(afterEntry?.operations[0]?.lastActivityAt?.getTime()).toBe(stamp.getTime())
	})

	it('surfaces the provisioning invite(s) that produced the Organization, with their computed status and issuer', async () => {
		const { userId: issuerId, ctx: issuerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(issuerCtx)

		const inviteId = crypto.randomUUID()
		await db.insert(organizationProvisioningInvites).values({
			id: inviteId,
			email: 'testeur@example.org',
			tier: 'FREE',
			expiresAt: new Date(Date.now() + 86_400_000),
			usedAt: new Date(),
			organizationId: org.id,
			createdBy: issuerId,
		})

		const record = await findInstanceOrganizationDetail(org.id)
		expect(record?.provisioningInvites).toEqual([
			expect.objectContaining({
				id: inviteId,
				status: 'used',
				createdByName: expect.any(String),
				createdAt: expect.any(Date),
			}),
		])
	})
})
