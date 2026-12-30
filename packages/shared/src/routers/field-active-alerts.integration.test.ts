import { db, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('field.missionContext, active alerts', () => {
	it('names who took the SOS in hand', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
		const admin = createCaller(adminCtx)
		await admin.operation.update({ id: operation.id, status: 'ACTIVE' })
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		const crew = createCaller(ctx)

		const alert = await crew.alert.raiseSos({ operationId: operation.id })
		const before = await crew.field.missionContext({ operationId: operation.id })
		expect(before.activeAlerts[0]).toMatchObject({ id: alert.id, acknowledgedByName: null })

		await admin.alert.acknowledge({ id: alert.id })
		const after = await crew.field.missionContext({ operationId: operation.id })
		expect(after.activeAlerts[0]).toMatchObject({
			state: 'acknowledged',
			acknowledgedByName: 'Router Test User',
		})
	})
})
