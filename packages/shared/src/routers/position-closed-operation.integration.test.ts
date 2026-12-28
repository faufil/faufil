import {
	assetPositionHistory,
	assetPositions,
	db,
	eq,
	operations,
	pool,
	positions,
	trackers,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { hashTrackerSecret } from '../tracker-secret'

afterAll(async () => {
	await pool.end()
})

// A CLOSED Operation stops ingesting live positions on every path; readings
// captured before `closedAt` (offline backlog) stay accepted; reopening lifts the rule.
const HOUR = 3_600_000

async function setup() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
	await caller.operation.update({ id: operation.id, status: 'CLOSED' })
	// Pin the closure an hour in the past so "before"/"after" are deterministic.
	const closedAt = new Date(Date.now() - HOUR)
	await db.update(operations).set({ closedAt }).where(eq(operations.id, operation.id))
	return { caller, operation, asset, closedAt }
}

const reading = (capturedAt: Date) => ({ lat: 48.85, lon: 2.35, accuracy: 10, capturedAt })

async function stored(assetId: string) {
	return db.select().from(positions).where(eq(positions.assetId, assetId))
}

describe('positions on a closed Operation', () => {
	it('position.report refuses a reading captured after closedAt with a distinct error', async () => {
		const { caller, operation, asset } = await setup()
		await expect(
			caller.position.report({
				operationId: operation.id,
				...reading(new Date(Date.now() - HOUR / 2)),
			}),
		).rejects.toMatchObject({ code: 'PRECONDITION_FAILED', message: 'OPERATION_CLOSED' })
		expect(await stored(asset.id)).toHaveLength(0)
	})

	it('position.reportBatch accepts the backlog captured before closedAt and drops the rest', async () => {
		const { caller, operation, asset, closedAt } = await setup()
		await caller.position.reportBatch({
			operationId: operation.id,
			readings: [
				reading(new Date(closedAt.getTime() - HOUR)),
				reading(new Date(closedAt.getTime() + HOUR / 2)),
			],
		})
		const rows = await stored(asset.id)
		expect(rows).toHaveLength(1)
		expect(rows[0]?.capturedAt.getTime()).toBeLessThan(closedAt.getTime())
	})

	it('position.reportBatch with only post-closure readings is refused', async () => {
		const { caller, operation, asset, closedAt } = await setup()
		await expect(
			caller.position.reportBatch({
				operationId: operation.id,
				readings: [reading(new Date(closedAt.getTime() + HOUR / 2))],
			}),
		).rejects.toMatchObject({ message: 'OPERATION_CLOSED' })
		expect(await stored(asset.id)).toHaveLength(0)
	})

	it('tracker.report after closedAt stores nothing', async () => {
		const { operation, asset } = await setup()
		const secret = crypto.randomUUID()
		await db.insert(trackers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			kind: 'fake',
			label: 'Fake tracker',
			secretHash: hashTrackerSecret(secret),
			assetId: asset.id,
		})
		await createCaller({
			session: null,
			headers: new Headers({ 'x-tracker-secret': secret }),
		}).tracker.report(reading(new Date(Date.now() - HOUR / 2)))
		expect(await stored(asset.id)).toHaveLength(0)
	})

	it('accepts reports again once the Operation is reopened', async () => {
		const { caller, operation, asset } = await setup()
		await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
		await caller.position.report({ operationId: operation.id, ...reading(new Date()) })
		expect(await stored(asset.id)).toHaveLength(1)
	})

	// A manual placement is a position too: it stops with the Operation.
	it('position.setManualPosition is refused and writes nothing', async () => {
		const { caller, operation, asset } = await setup()
		await expect(
			caller.position.setManualPosition({
				operationId: operation.id,
				assetId: asset.id,
				lat: 48.85,
				lon: 2.35,
			}),
		).rejects.toMatchObject({ code: 'PRECONDITION_FAILED', message: 'OPERATION_CLOSED' })
		const live = await db.select().from(assetPositions).where(eq(assetPositions.assetId, asset.id))
		const trail = await db
			.select()
			.from(assetPositionHistory)
			.where(eq(assetPositionHistory.assetId, asset.id))
		expect(live).toHaveLength(0)
		expect(trail).toHaveLength(0)
	})

	it('position.setManualPosition is accepted again once the Operation is reopened', async () => {
		const { caller, operation, asset } = await setup()
		await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.85,
			lon: 2.35,
		})
		const live = await db.select().from(assetPositions).where(eq(assetPositions.assetId, asset.id))
		expect(live).toHaveLength(1)
	})
})
