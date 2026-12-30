// `POST /v1/readings` with a `traccar` Connector, fed the message a real Traccar forwards.
import { db, eq, pool, positions } from '@faufil/db'
import captured from '@faufil/domain/src/fixtures/traccar-forward-teltonika.json'
import { resetReadingLimits } from '@faufil/shared'
import { openedOperationWithAssetAs } from '@faufil/shared/src/testing/opened-operation'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { app } from '../index'
import { resetReadingKeyLimit } from './readings'

afterAll(async () => {
	await pool.end()
})

beforeEach(() => {
	resetReadingLimits()
	resetReadingKeyLimit()
})

const imei = () => `35${Math.floor(Math.random() * 1e13)}`

// What Traccar sends with `forward.header` = `Authorization: Bearer <key>`.
function forward(key: string, deviceId: string, changes: Record<string, unknown> = {}) {
	const fixTime = new Date().toISOString()
	const body = {
		position: { ...captured.body.position, fixTime, deviceTime: fixTime, ...changes },
		device: { ...captured.body.device, uniqueId: deviceId, name: 'Boîtier VSAV 1' },
	}
	return () =>
		app.request('/v1/readings', {
			method: 'POST',
			headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
			body: JSON.stringify(body),
		})
}

async function statuses(response: Response): Promise<string[]> {
	expect(response.status).toBe(200)
	const body = (await response.json()) as { results: { status: string }[] }
	return body.results.map((result) => result.status)
}

async function setUp() {
	const { ctx } = await signUpAndAuthenticate()
	const caller = createCaller(ctx)
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
	const { key, connector } = await caller.connector.create({
		organizationId: org.id,
		type: 'traccar',
		name: 'Traccar du SDIS',
	})
	if (key === null) throw new Error('a Traccar Connector has a key')
	const box = await caller.organizationTracker.create({
		organizationId: org.id,
		connectorId: connector.id,
		nodeId: imei(),
		label: 'Boîtier VSAV 1',
	})
	await caller.organizationTracker.bind({
		organizationTrackerId: box.id,
		operationId: operation.id,
		assetId: asset.id,
	})
	return { asset, key, deviceId: box.nodeId }
}

const positionsOf = (assetId: string) =>
	db.select().from(positions).where(eq(positions.assetId, assetId))

describe('POST /v1/readings from Traccar', () => {
	it('moves the Moyen of the box, speed in m/s and no precision given', async () => {
		const { asset, key, deviceId } = await setUp()

		expect(await statuses(await forward(key, deviceId, { speed: 10 })())).toEqual(['stored'])

		const [stored] = await positionsOf(asset.id)
		expect(stored).toMatchObject({ lat: 48.8566, lon: 2.3522, heading: 90, accuracy: 30 })
		expect(stored?.speed).toBeCloseTo(5.14, 2)
	})

	it('keeps a position Traccar sends again once, as after the API was down', async () => {
		const { asset, key, deviceId } = await setUp()
		const send = forward(key, deviceId)

		expect(await statuses(await send())).toEqual(['stored'])
		expect(await statuses(await send())).toEqual(['duplicate'])
		expect(await positionsOf(asset.id)).toHaveLength(1)
	})

	it('answers invalid for an old position Traccar repeats', async () => {
		const { asset, key, deviceId } = await setUp()

		expect(await statuses(await forward(key, deviceId, { valid: false })())).toEqual(['invalid'])
		expect(await statuses(await forward(key, deviceId, { outdated: true })())).toEqual(['invalid'])
		expect(await positionsOf(asset.id)).toHaveLength(0)
	})

	it('400 for the common format sent to a traccar Connector', async () => {
		const { key, deviceId } = await setUp()
		const response = await app.request('/v1/readings', {
			method: 'POST',
			headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
			body: JSON.stringify({
				readings: [{ deviceId, lat: 1, lon: 1, capturedAt: new Date().toISOString() }],
			}),
		})
		expect(response.status).toBe(400)
		expect(await response.json()).toMatchObject({
			message: 'The body is not a Traccar message.',
		})
	})
})
