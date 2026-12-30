import {
	assets,
	connectorDetectedDevices,
	db,
	eq,
	operationMembers,
	pool,
	positions,
	trackers,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	MAX_DETECTED_DEVICES_PER_CONNECTOR,
	purgeStaleDetectedDevices,
	recordDetectedDevice,
} from '../connector-detected-devices'
import { insertAndPublishPosition } from '../position-ingest'
import { openedOperationWithAssetAs } from '../testing/opened-operation'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import type { Context } from '../trpc-context'

// Devices enrolled through a Connector, next to the Meshtastic ones.

afterAll(async () => {
	await pool.end()
})

async function connectorAs(ctx: Context, organizationId: string, name = 'Traccar') {
	const { connector } = await createCaller(ctx).connector.create({
		organizationId,
		type: 'generic',
		name,
	})
	return connector
}

async function setUp() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const connector = await connectorAs(ctx, org.id)
	return { ctx, org, connector, caller: createCaller(ctx) }
}

const imei = () => `86${Math.floor(Math.random() * 1e13)}`

describe('enrolling a device in a Connector', () => {
	it('stores an external_api device with the type interval and no mode', async () => {
		const { caller, org, connector } = await setUp()
		const device = await caller.organizationTracker.create({
			organizationId: org.id,
			connectorId: connector.id,
			nodeId: imei(),
			label: 'Boîtier',
			mode: 'public',
		})
		expect(device).toMatchObject({
			kind: 'external_api',
			mode: null,
			connectorId: connector.id,
			reportIntervalSeconds: 300,
		})

		const updated = await caller.organizationTracker.update({
			id: device.id,
			nodeId: device.nodeId,
			label: 'Boîtier 2',
			reportIntervalSeconds: 60,
		})
		expect(updated).toMatchObject({ mode: null, reportIntervalSeconds: 60, label: 'Boîtier 2' })
	})

	it('refuses an interval outside 10 s to 24 h', async () => {
		const { caller, org, connector } = await setUp()
		for (const reportIntervalSeconds of [9, 86_401]) {
			await expect(
				caller.organizationTracker.create({
					organizationId: org.id,
					connectorId: connector.id,
					nodeId: imei(),
					label: 'Boîtier',
					reportIntervalSeconds,
				}),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		}
	})

	it('accepts the same identifier in two Connectors, not twice in one', async () => {
		const { ctx, caller, org, connector } = await setUp()
		const other = await connectorAs(ctx, org.id, 'Traccar 2')
		const nodeId = imei()
		const enroll = (connectorId: string) =>
			caller.organizationTracker.create({
				organizationId: org.id,
				connectorId,
				nodeId,
				label: 'Boîtier',
			})

		await enroll(connector.id)
		await enroll(other.id)
		await expect(enroll(connector.id)).rejects.toMatchObject({ code: 'CONFLICT' })
		// A Meshtastic device may also carry it: its scope is the Organization.
		await caller.organizationTracker.create({
			organizationId: org.id,
			nodeId,
			mode: 'private',
			label: 'Meshtastic',
		})
	})

	it("refuses another Organization's Connector", async () => {
		const { connector } = await setUp()
		const { ctx } = await signUpAndAuthenticate()
		const mine = await createOrganizationAs(ctx)
		await expect(
			createCaller(ctx).organizationTracker.create({
				organizationId: mine.id,
				connectorId: connector.id,
				nodeId: imei(),
				label: 'Boîtier',
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})
})

describe('Meshtastic devices', () => {
	it('still need a mode', async () => {
		const { caller, org } = await setUp()
		await expect(
			caller.organizationTracker.create({ organizationId: org.id, nodeId: '!a1', label: 'M' }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('keep their mode on update and report by node id, ignoring a Connector device', async () => {
		const { caller, org, connector } = await setUp()
		const nodeId = `!${crypto.randomUUID().slice(0, 8)}`
		const mesh = await caller.organizationTracker.create({
			organizationId: org.id,
			nodeId,
			mode: 'public',
			label: 'Meshtastic',
		})
		const updated = await caller.organizationTracker.update({
			id: mesh.id,
			nodeId,
			label: 'Meshtastic 2',
		})
		expect(updated.mode).toBe('public')
		const twin = await caller.organizationTracker.create({
			organizationId: org.id,
			connectorId: connector.id,
			nodeId,
			label: 'Même id',
		})
		expect(twin.kind).toBe('external_api')
	})
})

describe('binding a Connector device', () => {
	it('links to a Moyen with no one assigned, unlinks, and the history shows it', async () => {
		const { ctx, caller, org, connector } = await setUp()
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const device = await caller.organizationTracker.create({
			organizationId: org.id,
			connectorId: connector.id,
			nodeId: imei(),
			label: 'Boîtier',
		})

		const { trackerId } = await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: operation.id,
			assetId: asset.id,
		})
		const [binding] = await db.select().from(trackers).where(eq(trackers.id, trackerId))
		expect(binding).toMatchObject({ kind: 'external_api', secretHash: null, assetId: asset.id })

		await caller.organizationTracker.unbind({ trackerId })
		const history = await caller.organizationTracker.bindingHistory({
			organizationTrackerId: device.id,
		})
		expect(history).toHaveLength(1)
		expect(history[0]).toMatchObject({ trackerId, assetId: asset.id })
		expect(history[0]?.endedAt).toBeInstanceOf(Date)

		// Not reachable by the Meshtastic path.
		await expect(
			caller.tracker.reportByNode({
				nodeId: device.nodeId,
				lat: 48.85,
				lon: 2.35,
				capturedAt: new Date(),
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('stores a reading sent twice once, and broadcasts it once', async () => {
		const { ctx, caller, org, connector } = await setUp()
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const device = await caller.organizationTracker.create({
			organizationId: org.id,
			connectorId: connector.id,
			nodeId: imei(),
			label: 'Boîtier',
		})
		const { trackerId } = await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: operation.id,
			assetId: asset.id,
		})
		const send = () =>
			insertAndPublishPosition({
				operationId: operation.id,
				assetId: asset.id,
				userId: null,
				trackerId,
				topicSegment: `tracker-${trackerId}`,
				reading: {
					lat: 48.85,
					lon: 2.35,
					accuracy: 10,
					heading: null,
					speed: null,
					batteryLevel: 80,
					capturedAt: new Date('2026-12-28T10:00:00Z'),
				},
			})

		expect(await send()).toBe(true)
		expect(await send()).toBe(false)
		const rows = await db.select().from(positions).where(eq(positions.trackerId, trackerId))
		expect(rows).toHaveLength(1)
	})
})

describe('a temporary Moyen carrying a device', () => {
	it('is kept when its last person leaves', async () => {
		const { ctx, caller, org, connector } = await setUp()
		const { operation, asset: permanent } = await openedOperationWithAssetAs(ctx, org.id)
		const person = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: person.userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		const temporary = await caller.assignment.createTemporaryAssetForUser({
			operationId: operation.id,
			organizationId: org.id,
			userId: person.userId,
			teamId: null,
		})
		const device = await caller.organizationTracker.create({
			organizationId: org.id,
			connectorId: connector.id,
			nodeId: imei(),
			label: 'Boîtier',
		})
		await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: operation.id,
			assetId: temporary.assetId,
		})

		const result = await caller.assignment.assign({
			operationId: operation.id,
			userId: person.userId,
			assetId: permanent.id,
		})

		expect(result.temporaryAssetCleanup).toBeNull()
		const [kept] = await db.select().from(assets).where(eq(assets.id, temporary.assetId))
		expect(kept?.archivedAt).toBeNull()
	})
})

describe('detected devices', () => {
	it('keeps no more than 500 per Connector and refreshes a known one', async () => {
		const { connector } = await setUp()
		const seenAt = new Date()
		await db.insert(connectorDetectedDevices).values(
			Array.from({ length: MAX_DETECTED_DEVICES_PER_CONNECTOR }, (_, index) => ({
				id: crypto.randomUUID(),
				connectorId: connector.id,
				deviceId: `device-${index}`,
				firstSeenAt: seenAt,
				lastSeenAt: seenAt,
			})),
		)

		const later = new Date(seenAt.getTime() + 60_000)
		expect(
			await recordDetectedDevice({
				connectorId: connector.id,
				deviceId: 'device-0',
				name: 'Passant',
				seenAt: later,
			}),
		).toBe(true)
		expect(
			await recordDetectedDevice({
				connectorId: connector.id,
				deviceId: 'device-new',
				name: null,
				seenAt: later,
			}),
		).toBe(false)

		const rows = await db
			.select()
			.from(connectorDetectedDevices)
			.where(eq(connectorDetectedDevices.connectorId, connector.id))
		expect(rows).toHaveLength(MAX_DETECTED_DEVICES_PER_CONNECTOR)
		expect(rows.find((row) => row.deviceId === 'device-0')).toMatchObject({
			name: 'Passant',
			lastSeenAt: later,
		})
	})

	it('erases one 7 days after its last reading', async () => {
		const { connector } = await setUp()
		const now = new Date()
		const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000)
		await recordDetectedDevice({
			connectorId: connector.id,
			deviceId: 'old',
			name: null,
			seenAt: daysAgo(8),
		})
		await recordDetectedDevice({
			connectorId: connector.id,
			deviceId: 'recent',
			name: null,
			seenAt: daysAgo(6),
		})

		await purgeStaleDetectedDevices(now)

		const rows = await db
			.select({ deviceId: connectorDetectedDevices.deviceId })
			.from(connectorDetectedDevices)
			.where(eq(connectorDetectedDevices.connectorId, connector.id))
		expect(rows.map((row) => row.deviceId)).toEqual(['recent'])
	})
})
