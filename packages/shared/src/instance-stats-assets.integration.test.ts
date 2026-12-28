import { assetPositions, db, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { getInstanceStats } from './instance-stats'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('getInstanceStats, Moyens of ACTIVE Operations only', () => {
	it('leaves out the Moyens of an Operation that is not ACTIVE, as the Organizations table does', async () => {
		const now = new Date()
		const before = await getInstanceStats(now)

		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		await db.insert(assetPositions).values({
			assetId: asset.id,
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			lastCapturedAt: new Date(),
		})
		const caller = createCaller(ctx)
		await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
		const whileActive = await getInstanceStats(now)
		expect(whileActive.assets.total - before.assets.total).toBe(1)
		expect(whileActive.assets.fresh - before.assets.fresh).toBe(1)

		await caller.operation.update({ id: operation.id, status: 'CLOSED' })
		const afterClosing = await getInstanceStats(now)
		expect(afterClosing.assets.total).toBe(before.assets.total)
		expect(afterClosing.assets.fresh).toBe(before.assets.fresh)
	})
})
