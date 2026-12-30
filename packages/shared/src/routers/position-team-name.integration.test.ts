import { pool } from '@faufil/db'
import { afterAll, expect, it } from 'vitest'
import { openedOperationWithAssetAs } from '../testing/opened-operation'
import {
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// The App Terrain's `@` list shows each Moyen with its Équipe, an uncrewed one included.
it("listMyOrganizationCurrentAssets gives each Moyen's Équipe", async () => {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	const north = await caller.team.create({
		name: 'Nord',
		operationId: operation.id,
		organizationId: org.id,
	})
	const inTeam = await caller.asset.create({
		name: 'Patrouille Nord',
		assetTypeId: await defaultAssetTypeId(ctx, operation.id),
		organizationId: org.id,
		operationId: operation.id,
		statusId: asset.statusId,
		teamId: north.id,
	})
	await caller.assignment.assign({ operationId: operation.id, userId, assetId: inTeam.id })
	await caller.position.report({
		operationId: operation.id,
		lat: 44.7,
		lon: 5.45,
		accuracy: 10,
		capturedAt: new Date(),
	})

	const rows = await waitFor(async () => {
		const result = await caller.position.listMyOrganizationCurrentAssets({
			operationId: operation.id,
		})
		return result.length > 0 ? result : undefined
	})
	expect(rows.find((row) => row.assetId === inTeam.id)?.teamName).toBe('Nord')
})
