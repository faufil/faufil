// `POST /v1/readings` end to end on PostgreSQL: a Connector key, a device enrolled and
// linked to a Moyen with no one assigned, and every result a reading can get.
import {
	assets,
	connectorDetectedDevices,
	connectors,
	db,
	eq,
	operations,
	organizationTrackers,
	pool,
	positions,
} from '@faufil/db'
import { resetReadingLimits } from '@faufil/shared'
import { READINGS_PER_DEVICE_PER_MINUTE } from '@faufil/shared/src/connector-readings'
import { openedOperationWithAssetAs } from '@faufil/shared/src/testing/opened-operation'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { authorizeApplication, createPerson } from '../application-oauth-test-helpers'
import { app } from '../index'
import { READINGS_PER_KEY_PER_MINUTE, resetReadingKeyLimit } from './readings'

afterAll(async () => {
	await pool.end()
})

beforeEach(() => {
	resetReadingLimits()
	resetReadingKeyLimit()
})

const imei = () => `86${Math.floor(Math.random() * 1e13)}`
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

function send(key: string | null, body: unknown) {
	return app.request('/v1/readings', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			...(key ? { authorization: `Bearer ${key}` } : {}),
		},
		body: typeof body === 'string' ? body : JSON.stringify(body),
	})
}

async function statuses(response: Response): Promise<string[]> {
	expect(response.status).toBe(200)
	const body = (await response.json()) as { results: { status: string }[] }
	return body.results.map((result) => result.status)
}

function reading(deviceId: string, extra: Record<string, unknown> = {}) {
	return { deviceId, lat: 44.75, lon: 5.37, capturedAt: new Date().toISOString(), ...extra }
}

// A Connector, one device linked to a Moyen with no one assigned, one enrolled and not linked.
async function setUp() {
	const { ctx } = await signUpAndAuthenticate()
	const caller = createCaller(ctx)
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
	const { connector, key } = await caller.connector.create({
		organizationId: org.id,
		type: 'generic',
		name: 'Traccar',
	})
	const enroll = (label: string) =>
		caller.organizationTracker.create({
			organizationId: org.id,
			connectorId: connector.id,
			nodeId: imei(),
			label,
		})
	const linked = await enroll('Boîtier lié')
	const unlinked = await enroll('Boîtier rangé')
	const { trackerId } = await caller.organizationTracker.bind({
		organizationTrackerId: linked.id,
		operationId: operation.id,
		assetId: asset.id,
	})
	return { caller, org, operation, asset, connector, key, linked, unlinked, trackerId }
}

const positionsOf = (assetId: string) =>
	db.select().from(positions).where(eq(positions.assetId, assetId))

describe('POST /v1/readings', () => {
	it('stores a known device, detects an unknown one, refuses one out of bounds', async () => {
		const { asset, connector, key, linked, trackerId } = await setUp()
		const stranger = imei()
		const strangerLat = 40 + Math.random()

		const results = await statuses(
			await send(key, {
				readings: [
					reading(linked.nodeId, { batteryLevel: 81, heading: 90, speed: 3 }),
					reading(stranger, { deviceName: 'Passant', lat: strangerLat }),
					reading(linked.nodeId, { lat: 91 }),
				],
			}),
		)

		expect(results).toEqual(['stored', 'unknown_device', 'invalid'])
		const stored = await positionsOf(asset.id)
		expect(stored).toHaveLength(1)
		expect(stored[0]).toMatchObject({ trackerId, userId: null, accuracy: 30, batteryLevel: 81 })

		const [detected] = await db
			.select()
			.from(connectorDetectedDevices)
			.where(eq(connectorDetectedDevices.deviceId, stranger))
		expect(detected).toMatchObject({ connectorId: connector.id, name: 'Passant' })
		const strangerRows = await db.select().from(positions).where(eq(positions.lat, strangerLat))
		expect(strangerRows).toHaveLength(0)

		const [device] = await db
			.select()
			.from(organizationTrackers)
			.where(eq(organizationTrackers.id, linked.id))
		expect(device?.lastBatteryLevel).toBe(81)
		const [row] = await db.select().from(connectors).where(eq(connectors.id, connector.id))
		expect(row?.lastReadingAt).toBeInstanceOf(Date)
	})

	it('answers duplicate for a reading sent twice', async () => {
		const { asset, key, linked } = await setUp()
		const same = reading(linked.nodeId, { accuracy: 8 })
		expect(await statuses(await send(key, { readings: [same] }))).toEqual(['stored'])
		expect(await statuses(await send(key, { readings: [same, same] }))).toEqual([
			'duplicate',
			'duplicate',
		])
		expect(await positionsOf(asset.id)).toHaveLength(1)
	})

	it('keeps no position of a device not linked, or captured before its link', async () => {
		const { asset, key, linked, unlinked } = await setUp()

		const results = await statuses(
			await send(key, {
				readings: [
					reading(unlinked.nodeId, { batteryLevel: 40 }),
					reading(linked.nodeId, { capturedAt: minutesAgo(60) }),
				],
			}),
		)

		expect(results).toEqual(['not_linked', 'not_linked'])
		expect(await positionsOf(asset.id)).toHaveLength(0)
		const [device] = await db
			.select()
			.from(organizationTrackers)
			.where(eq(organizationTrackers.id, unlinked.id))
		expect(device?.lastBatteryLevel).toBe(40)
		expect(device?.lastSeenAt).toBeInstanceOf(Date)
	})

	it('answers paused for a Moyen in Pause', async () => {
		const { caller, asset, operation, key, linked } = await setUp()
		const statusList = await caller.assetStatus.list({ operationId: operation.id })
		const unavailable = statusList.find((status) => status.code === 'unavailable')
		if (!unavailable) throw new Error('unavailable status not seeded')
		await db.update(assets).set({ statusId: unavailable.id }).where(eq(assets.id, asset.id))

		expect(await statuses(await send(key, { readings: [reading(linked.nodeId)] }))).toEqual([
			'paused',
		])
		expect(await positionsOf(asset.id)).toHaveLength(0)
	})

	it('answers operation_closed for a reading captured after the closure', async () => {
		const { asset, operation, key, linked } = await setUp()
		await db
			.update(operations)
			.set({ status: 'CLOSED', closedAt: new Date(Date.now() - 1000) })
			.where(eq(operations.id, operation.id))

		expect(await statuses(await send(key, { readings: [reading(linked.nodeId)] }))).toEqual([
			'operation_closed',
		])
		expect(await positionsOf(asset.id)).toHaveLength(0)
	})

	it('answers operation_not_open in preparation, and still refreshes the device', async () => {
		const { asset, operation, key, linked } = await setUp()
		await db.update(operations).set({ status: 'PREPARING' }).where(eq(operations.id, operation.id))

		const sent = await send(key, { readings: [reading(linked.nodeId, { batteryLevel: 58 })] })
		expect(await statuses(sent)).toEqual(['operation_not_open'])
		expect(await positionsOf(asset.id)).toHaveLength(0)
		const [device] = await db
			.select()
			.from(organizationTrackers)
			.where(eq(organizationTrackers.id, linked.id))
		expect(device?.lastBatteryLevel).toBe(58)
	})

	it(`answers too_many past ${READINGS_PER_DEVICE_PER_MINUTE} readings a minute for a device`, async () => {
		const { key } = await setUp()
		const deviceId = imei()
		const lot = { readings: Array.from({ length: 200 }, () => reading(deviceId)) }
		await statuses(await send(key, lot))
		const results = await statuses(await send(key, lot))
		expect(results.filter((status) => status === 'too_many')).toHaveLength(100)
		expect(results.slice(0, 100).every((status) => status === 'unknown_device')).toBe(true)
	})

	it(`refuses with 429 past ${READINGS_PER_KEY_PER_MINUTE} readings a minute for a key`, async () => {
		const { key } = await setUp()
		const lot = () => ({ readings: Array.from({ length: 200 }, () => reading(imei())) })
		for (let call = 0; call < READINGS_PER_KEY_PER_MINUTE / 200; call++) {
			resetReadingLimits()
			expect((await send(key, lot())).status).toBe(200)
		}
		const refused = await send(key, lot())
		expect(refused.status).toBe(429)
		expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0)
	}, 60_000)
})

describe('POST /v1/readings refusals', () => {
	it('401 without a key, with a wrong one, with an Application token', async () => {
		const body = { readings: [reading(imei())] }
		const { tokens } = await authorizeApplication(await createPerson())
		for (const key of [null, 'fck_nope', tokens.access_token]) {
			const response = await send(key, body)
			expect(response.status).toBe(401)
			expect(await response.json()).toMatchObject({ code: 'UNAUTHORIZED' })
		}
	})

	it('refuses a replaced key and a disabled Connector from the next call', async () => {
		const { caller, connector, key, linked } = await setUp()
		const body = { readings: [reading(linked.nodeId)] }

		const { key: replaced } = await caller.connector.regenerateKey({ id: connector.id })
		expect((await send(key, body)).status).toBe(401)

		await caller.connector.setEnabled({ id: connector.id, enabled: false })
		const disabled = await send(replaced, body)
		expect(disabled.status).toBe(403)
		expect(await disabled.json()).toMatchObject({ code: 'CONNECTOR_DISABLED' })
	})

	it('400 for a body that cannot be read', async () => {
		const { key } = await setUp()
		const tooMany = { readings: Array.from({ length: 201 }, () => reading(imei())) }
		for (const body of ['{not json', 'null', { readings: [] }, { reading: [] }, tooMany]) {
			expect((await send(key, body)).status).toBe(400)
		}
	})

	it('413 with a JSON error for a body over 1 MB', async () => {
		const { key } = await setUp()
		const response = await send(key, `{"readings":["${'x'.repeat(1024 * 1024)}"]}`)
		expect(response.status).toBe(413)
		expect(await response.json()).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' })
	})

	it('opens no other /v1 route with a Connector key', async () => {
		const { key } = await setUp()
		const me = await app.request('/v1/me', { headers: { authorization: `Bearer ${key}` } })
		expect(me.status).toBe(401)
		const operationsList = await app.request('/v1/operations', {
			headers: { authorization: `Bearer ${key}` },
		})
		expect(operationsList.status).toBe(401)
	})
})
