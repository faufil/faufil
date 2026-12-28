import { db, operationMembers, pool } from '@faufil/db'
import {
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

afterAll(async () => {
	await pool.end()
})

describe('asset.get', () => {
	// asset.get read an Asset by id alone, for any signed-in account.
	it('asset.get is reserved to Operation members and hides existence from others', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Asset Get Guard Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const activeStatus = statuses.find((s) => s.code === 'active')
		if (!activeStatus) throw new Error('active status not seeded')
		const asset = await caller.asset.create({
			name: 'Moyen Cloisonné',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: activeStatus.id,
		})

		// Signed in, but not a member of the Operation.
		const { userId: outsiderId, ctx: outsiderCtx } = await signUpAndAuthenticate()
		expect(await createCaller(outsiderCtx).asset.get({ id: asset.id })).toBeNull()

		// Any Operation role reads it, Observer included.
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: outsiderId,
			organizationId: org.id,
			role: 'OBSERVER',
		})
		const seen = await createCaller(outsiderCtx).asset.get({ id: asset.id })
		expect(seen?.id).toBe(asset.id)

		// Unknown id still returns null.
		expect(await caller.asset.get({ id: crypto.randomUUID() })).toBeNull()
	})
})
