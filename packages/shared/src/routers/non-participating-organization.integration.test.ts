import { and, assets, db, eq, operationMembers, pool, teams } from '@faufil/db'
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

// A Team or an Asset can only belong to an Organization that takes part in
// the Operation. An Operation Admin used to attach one to any Organization id.
describe('Team and Asset of an Organization that does not take part in the Operation', () => {
	async function setUp() {
		const { ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)
		const org = await createOrganizationAs(ctx)
		const outsider = await createOrganizationAs(ctx)
		const operation = await caller.operation.create({
			name: 'Participation Guard Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const activeStatus = statuses.find((s) => s.code === 'active')
		if (!activeStatus) throw new Error('active status not seeded')
		const assetTypeId = await defaultAssetTypeId(ctx, operation.id)
		return { caller, org, outsider, operation, statusId: activeStatus.id, assetTypeId }
	}

	it('team.create refuses it, even for an Operation Admin, and accepts a participating one', async () => {
		const { caller, org, outsider, operation } = await setUp()

		await expect(
			caller.team.create({
				operationId: operation.id,
				organizationId: outsider.id,
				name: 'Équipe',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		const stray = await db
			.select({ id: teams.id })
			.from(teams)
			.where(and(eq(teams.operationId, operation.id), eq(teams.organizationId, outsider.id)))
		expect(stray).toHaveLength(0)

		const team = await caller.team.create({
			operationId: operation.id,
			organizationId: org.id,
			name: 'Équipe',
		})
		expect(team.organizationId).toBe(org.id)
	})

	it('asset.create refuses it, even for an Operation Admin', async () => {
		const { caller, outsider, operation, statusId, assetTypeId } = await setUp()

		await expect(
			caller.asset.create({
				name: 'Moyen étranger',
				assetTypeId,
				organizationId: outsider.id,
				operationId: operation.id,
				statusId,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		const stray = await db
			.select({ id: assets.id })
			.from(assets)
			.where(and(eq(assets.operationId, operation.id), eq(assets.organizationId, outsider.id)))
		expect(stray).toHaveLength(0)
	})

	it('assignment.createTemporaryAssetForUser refuses it, even for an Operation Admin', async () => {
		const { caller, org, outsider, operation } = await setUp()
		const { userId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		await expect(
			caller.assignment.createTemporaryAssetForUser({
				operationId: operation.id,
				organizationId: outsider.id,
				userId,
				teamId: null,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		const stray = await db
			.select({ id: assets.id })
			.from(assets)
			.where(and(eq(assets.operationId, operation.id), eq(assets.organizationId, outsider.id)))
		expect(stray).toHaveLength(0)
	})
})
