import {
	assetPositionHistory,
	assetPositions,
	db,
	eq,
	operations,
	organizationTrackers,
	pool,
	positions,
	trackers,
} from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { mqttClient } from '../realtime'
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

afterEach(() => {
	vi.restoreAllMocks()
})

// The server keeps and broadcasts no position captured before the Operation opened, from any
// source. Positions start at the opening; the Coordination can still place a Moyen by hand.
const HOUR = 3_600_000

async function setup() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	expect(operation.status).toBe('PREPARING')
	return { caller, org, operation, asset }
}

// Opens the Operation, then pins the opening an hour ago so "before"/"after" are deterministic.
async function open(caller: ReturnType<typeof createCaller>, operationId: string) {
	await caller.operation.update({ id: operationId, status: 'ACTIVE' })
	const activatedAt = new Date(Date.now() - HOUR)
	await db.update(operations).set({ activatedAt }).where(eq(operations.id, operationId))
	return activatedAt
}

const reading = (capturedAt: Date) => ({ lat: 48.85, lon: 2.35, accuracy: 10, capturedAt })

function watchPublishes(operationId: string) {
	const publish = vi.spyOn(mqttClient, 'publishAsync')
	return () =>
		publish.mock.calls.filter(([topic]) => String(topic).includes(`/operations/${operationId}/`))
}

async function written(assetId: string) {
	const [raw, live, trail] = await Promise.all([
		db.select().from(positions).where(eq(positions.assetId, assetId)),
		db.select().from(assetPositions).where(eq(assetPositions.assetId, assetId)),
		db.select().from(assetPositionHistory).where(eq(assetPositionHistory.assetId, assetId)),
	])
	return { raw, live, trail }
}

async function expectNothingWritten(assetId: string) {
	const { raw, live, trail } = await written(assetId)
	expect(raw).toHaveLength(0)
	expect(live).toHaveLength(0)
	expect(trail).toHaveLength(0)
}

async function seedSecretTracker(operationId: string, assetId: string) {
	const secret = crypto.randomUUID()
	const id = crypto.randomUUID()
	await db.insert(trackers).values({
		id,
		operationId,
		kind: 'fake',
		label: 'Fake tracker',
		secretHash: hashTrackerSecret(secret),
		assetId,
	})
	const caller = createCaller({
		session: null,
		headers: new Headers({ 'x-tracker-secret': secret }),
	})
	return { id, caller }
}

async function seedNodeTracker(organizationId: string, operationId: string, assetId: string) {
	const nodeId = `!${crypto.randomUUID()}`
	const orgTrackerId = crypto.randomUUID()
	await db.insert(organizationTrackers).values({
		id: orgTrackerId,
		organizationId,
		kind: 'meshtastic',
		mode: 'private',
		nodeId,
		label: 'Balise',
	})
	const bindingId = crypto.randomUUID()
	await db.insert(trackers).values({
		id: bindingId,
		operationId,
		kind: 'meshtastic',
		label: 'Balise binding',
		secretHash: null,
		assetId,
		organizationTrackerId: orgTrackerId,
	})
	return { nodeId, orgTrackerId, bindingId }
}

describe('positions on an Operation in preparation', () => {
	it('position.report is ignored without an error and publishes nothing', async () => {
		const { caller, operation, asset } = await setup()
		const published = watchPublishes(operation.id)
		await caller.position.report({ operationId: operation.id, ...reading(new Date()) })
		await expectNothingWritten(asset.id)
		expect(published()).toHaveLength(0)
	})

	it('position.reportBatch is ignored without an error and publishes nothing', async () => {
		const { caller, operation, asset } = await setup()
		const published = watchPublishes(operation.id)
		await caller.position.reportBatch({
			operationId: operation.id,
			readings: [reading(new Date(Date.now() - 1000)), reading(new Date())],
		})
		await expectNothingWritten(asset.id)
		expect(published()).toHaveLength(0)
	})

	it('tracker.report stores nothing but refreshes "seen at" and the battery', async () => {
		const { operation, asset } = await setup()
		const tracker = await seedSecretTracker(operation.id, asset.id)
		const published = watchPublishes(operation.id)
		await tracker.caller.tracker.report({ ...reading(new Date()), batteryLevel: 64 })
		await expectNothingWritten(asset.id)
		expect(published()).toHaveLength(0)
		const [row] = await db.select().from(trackers).where(eq(trackers.id, tracker.id))
		expect(row?.lastSeenAt).not.toBeNull()
		expect(row?.batteryLevel).toBe(64)
	})

	it('tracker.reportByNode stores nothing but refreshes "seen at" and the battery', async () => {
		const { caller, org, operation, asset } = await setup()
		const { nodeId, orgTrackerId, bindingId } = await seedNodeTracker(
			org.id,
			operation.id,
			asset.id,
		)
		const published = watchPublishes(operation.id)
		await caller.tracker.reportByNode({
			nodeId,
			lat: 48.9,
			lon: 2.4,
			batteryLevel: 71,
			capturedAt: new Date(),
		})
		await expectNothingWritten(asset.id)
		expect(published()).toHaveLength(0)
		const [binding] = await db.select().from(trackers).where(eq(trackers.id, bindingId))
		expect(binding?.lastSeenAt).not.toBeNull()
		expect(binding?.batteryLevel).toBe(71)
		const [device] = await db
			.select()
			.from(organizationTrackers)
			.where(eq(organizationTrackers.id, orgTrackerId))
		expect(device?.lastSeenAt).not.toBeNull()
		expect(device?.lastBatteryLevel).toBe(71)
	})

	it('a batch that straddles the opening keeps only the readings after it', async () => {
		const { caller, operation, asset } = await setup()
		const activatedAt = await open(caller, operation.id)
		await caller.position.reportBatch({
			operationId: operation.id,
			readings: [
				reading(new Date(activatedAt.getTime() - HOUR / 2)),
				reading(new Date(activatedAt.getTime() + HOUR / 2)),
			],
		})
		const { raw } = await written(asset.id)
		expect(raw).toHaveLength(1)
		expect(raw[0]?.capturedAt.getTime()).toBeGreaterThan(activatedAt.getTime())
	})

	it('a reading captured before the opening and sent after it is ignored', async () => {
		const { caller, operation, asset } = await setup()
		const activatedAt = await open(caller, operation.id)
		await caller.position.report({
			operationId: operation.id,
			...reading(new Date(activatedAt.getTime() - 1000)),
		})
		expect((await written(asset.id)).raw).toHaveLength(0)
	})

	it('ignores readings again after a return to preparation, and takes them at the next opening', async () => {
		const { caller, operation, asset } = await setup()
		await open(caller, operation.id)
		await caller.operation.update({ id: operation.id, status: 'PREPARING' })
		await caller.position.report({ operationId: operation.id, ...reading(new Date()) })
		expect((await written(asset.id)).raw).toHaveLength(0)

		await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
		await caller.position.report({ operationId: operation.id, ...reading(new Date()) })
		expect((await written(asset.id)).raw).toHaveLength(1)
	})

	it('an ACTIVE Operation with no opening time (an old row) takes readings as before', async () => {
		const { caller, operation, asset } = await setup()
		await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
		await db.update(operations).set({ activatedAt: null }).where(eq(operations.id, operation.id))
		await caller.position.report({
			operationId: operation.id,
			...reading(new Date(Date.now() - 2 * HOUR)),
		})
		expect((await written(asset.id)).raw).toHaveLength(1)
	})

	it('the Coordination can still place a Moyen by hand', async () => {
		const { caller, operation, asset } = await setup()
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.85,
			lon: 2.35,
		})
		const { live, trail } = await written(asset.id)
		expect(live).toHaveLength(1)
		expect(trail).toHaveLength(1)
	})
})
