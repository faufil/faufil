import { db, eq, operationPublicLinks, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// The service account of a public link is never crew.
describe('public link service account is not assignable', () => {
	async function setUp() {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Service account op',
			owningOrganizationId: org.id,
			type: 'TRAINING',
		})
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const asset = await caller.asset.create({
			name: 'Ambulance 1',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: statuses.find((s) => s.code === 'active')?.id as string,
		})
		const link = await caller.operationPublicLink.create({
			operationId: operation.id,
			label: 'Mairie de test',
		})
		const [row] = await db
			.select({ serviceUserId: operationPublicLinks.serviceUserId })
			.from(operationPublicLinks)
			.where(eq(operationPublicLinks.id, link.id))
		return { caller, operation, asset, serviceUserId: row?.serviceUserId as string }
	}

	it('assignment.assign refuses it with an explicit error', async () => {
		const { caller, operation, asset, serviceUserId } = await setUp()
		await expect(
			caller.assignment.assign({
				operationId: operation.id,
				userId: serviceUserId,
				assetId: asset.id,
			}),
		).rejects.toMatchObject({
			code: 'BAD_REQUEST',
			message: expect.stringContaining('public link'),
		})
	})

	it('operationMember.list flags it so the client can exclude it', async () => {
		const { caller, operation, serviceUserId } = await setUp()
		const members = await caller.operationMember.list({ operationId: operation.id })
		const service = members.find((m) => m.userId === serviceUserId)
		expect(service?.isPublicLinkService).toBe(true)
		expect(
			members.filter((m) => m.userId !== serviceUserId).every((m) => !m.isPublicLinkService),
		).toBe(true)
	})
})
