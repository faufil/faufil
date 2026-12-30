import { db, eq, operations, pool, positions, trackers } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const HOUR = 3_600_000

async function setup() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	const second = await caller.asset.create({
		name: 'Ambulance 2',
		assetTypeId: await defaultAssetTypeId(ctx, operation.id),
		organizationId: org.id,
		operationId: operation.id,
		statusId: asset.statusId,
	})
	return { caller, userId, operation, asset, second }
}

async function open(caller: ReturnType<typeof createCaller>, operationId: string) {
	await caller.operation.update({ id: operationId, status: 'ACTIVE' })
	const activatedAt = new Date(Date.now() - HOUR)
	await db.update(operations).set({ activatedAt }).where(eq(operations.id, operationId))
	return activatedAt
}

function reading(operationId: string, assetId: string, capturedAt: Date, userId: string) {
	return {
		id: crypto.randomUUID(),
		operationId,
		assetId,
		userId,
		lat: 44.7,
		lon: 5.4,
		accuracy: 10,
		capturedAt,
	}
}

describe('position.coverage', () => {
	it('is empty before the opening', async () => {
		const { caller, operation } = await setup()
		expect(await caller.position.coverage({ operationId: operation.id })).toEqual({
			beaconAssetIds: [],
			sendingAssetIds: [],
		})
	})

	it('counts a reading since the opening, not one before it nor a manual placement', async () => {
		const { caller, userId, operation, asset, second } = await setup()
		const activatedAt = await open(caller, operation.id)
		await db
			.insert(positions)
			.values([
				reading(operation.id, asset.id, new Date(activatedAt.getTime() + 60_000), userId),
				reading(operation.id, second.id, new Date(activatedAt.getTime() - 60_000), userId),
			])
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: second.id,
			lat: 44.71,
			lon: 5.41,
			source: 'map',
		})
		const coverage = await caller.position.coverage({ operationId: operation.id })
		expect(coverage.sendingAssetIds).toEqual([asset.id])
	})

	it('lists the Moyens with a live beacon, not an ended one', async () => {
		const { caller, operation, asset, second } = await setup()
		const beacon = { operationId: operation.id, kind: 'fake' as const, secretHash: null }
		await db.insert(trackers).values([
			{ ...beacon, id: crypto.randomUUID(), label: 'A', secretHash: 'a', assetId: asset.id },
			{
				...beacon,
				id: crypto.randomUUID(),
				label: 'B',
				secretHash: 'b',
				assetId: second.id,
				endedAt: new Date(),
			},
		])
		const coverage = await caller.position.coverage({ operationId: operation.id })
		expect(coverage.beaconAssetIds).toEqual([asset.id])
	})

	it('refuses a person outside the Operation', async () => {
		const { operation } = await setup()
		const { ctx } = await signUpAndAuthenticate()
		await expect(
			createCaller(ctx).position.coverage({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
