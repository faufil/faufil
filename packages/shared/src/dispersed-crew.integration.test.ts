// And §8: a dispersed crew's centre can stand where nobody is, so the
// arrival, the departure and the SOS look at the people. Through the real recompute: readings
// straight in `positions`, then `recomputeAssetPosition` with the batch of one person.
import { asc, db, eq, operationMembers, poiAssignments, pool, positions } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { recomputeAssetPosition } from './realtime'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
	waitFor,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const METERS_PER_DEGREE_LAT = 111_320
const METERS_PER_DEGREE_LON = METERS_PER_DEGREE_LAT * Math.cos((44.75 * Math.PI) / 180)
const POI = { lat: 44.75, lon: 5.37 }
// A point `meters` from the POI, `degrees` clockwise from north.
function from(meters: number, degrees = 0) {
	const angle = (degrees * Math.PI) / 180
	return {
		lat: POI.lat + (meters * Math.cos(angle)) / METERS_PER_DEGREE_LAT,
		lon: POI.lon + (meters * Math.sin(angle)) / METERS_PER_DEGREE_LON,
	}
}

// A Moyen with `size` people aboard, dispatched to the POI, with `B` planned behind it.
async function dispersedCrew(size: number, options: { tour?: boolean } = {}) {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
	const userIds = [userId]
	const callers = [caller]
	for (let i = 1; i < size; i += 1) {
		const other = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: other.userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		userIds.push(other.userId)
		callers.push(createCaller(other.ctx))
	}
	for (const id of userIds) {
		await caller.assignment.assign({ operationId: operation.id, userId: id, assetId: asset.id })
	}
	const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
	const poi = await caller.poi.create({
		operationId: operation.id,
		name: 'Poste',
		poiTypeId,
		...POI,
	})
	if (options.tour) {
		const next = await caller.poi.create({
			operationId: operation.id,
			name: 'Suivant',
			poiTypeId,
			...from(2000, 180),
		})
		await caller.tour.addStop({ assetId: asset.id, poiId: next.id })
		await caller.operation.update({ id: operation.id, tourAutoAdvanceEnabled: true })
	}
	const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
	const [row] = await db.select().from(poiAssignments).where(eq(poiAssignments.id, dispatch.id))
	const start = row?.startedAt ?? new Date()
	const at = (seconds: number) => new Date(start.getTime() + seconds * 1000)
	return { operation, asset, userIds, callers, dispatch, at }
}

type Crew = Awaited<ReturnType<typeof dispersedCrew>>
type Sent = { lat: number; lon: number; seconds: number; batteryLevel?: number }

// Stores one person's readings, as the ingestion does, and recomputes with them as the batch.
async function send(crew: Crew, person: number, readings: Array<Sent>) {
	const rows = readings.map((reading) => ({
		id: generateId(),
		operationId: crew.operation.id,
		assetId: crew.asset.id,
		userId: crew.userIds[person],
		trackerId: null,
		lat: reading.lat,
		lon: reading.lon,
		accuracy: 10,
		heading: null,
		speed: null,
		batteryLevel: reading.batteryLevel ?? null,
		capturedAt: crew.at(reading.seconds),
	}))
	await db.insert(positions).values(rows)
	await recomputeAssetPosition(crew.asset.id, crew.operation.id, {
		now: rows[rows.length - 1]?.capturedAt,
		batch: { emitterUserId: crew.userIds[person], emitterTrackerId: null, readings: rows },
	})
	// The arrival and departure checks are fire-and-forget off the recompute.
	await new Promise((resolve) => setTimeout(resolve, 400))
}

async function dispatchesOf(crew: Crew) {
	return db
		.select()
		.from(poiAssignments)
		.where(eq(poiAssignments.assetId, crew.asset.id))
		.orderBy(asc(poiAssignments.createdAt))
}

describe('arrival of a dispersed crew', () => {
	it('arrives on the first person within 50 m, dated by that reading, the centre far away', async () => {
		const crew = await dispersedCrew(3)
		await send(crew, 1, [{ ...from(600), seconds: 5 }])
		await send(crew, 2, [{ ...from(620), seconds: 6 }])
		// Sent in the background, a lot: the second reading is 20 m from the POI.
		await send(crew, 0, [
			{ ...from(300), seconds: 7 },
			{ ...from(20), seconds: 8 },
		])

		const [dispatch] = await waitFor(async () => {
			const rows = await dispatchesOf(crew)
			return rows[0]?.arrivedAt ? rows : undefined
		})
		expect(dispatch?.arrivedAt).toEqual(crew.at(8))
	})

	it('does not arrive on a centre within 50 m when nobody is', async () => {
		const crew = await dispersedCrew(3)
		await send(crew, 0, [{ ...from(300, 0), seconds: 5 }])
		await send(crew, 1, [{ ...from(300, 120), seconds: 6 }])
		await send(crew, 2, [{ ...from(300, 240), seconds: 7 }])

		const [dispatch] = await dispatchesOf(crew)
		expect(dispatch?.arrivedAt).toBeNull()
	})
})

describe('departure of a dispersed crew', () => {
	it('waits for the last person on site, then moves on once', async () => {
		const crew = await dispersedCrew(2, { tour: true })
		await send(crew, 0, [{ ...POI, seconds: 5 }])
		await send(crew, 1, [{ ...POI, seconds: 6 }])
		expect((await dispatchesOf(crew))[0]?.arrivedAt).toEqual(crew.at(5))

		// One leaves, the other stays.
		await send(crew, 0, [
			{ ...from(300), seconds: 20 },
			{ ...from(300), seconds: 30 },
		])
		await send(crew, 1, [{ ...POI, seconds: 35 }])
		await send(crew, 0, [{ ...from(300), seconds: 40 }])
		expect(await dispatchesOf(crew)).toHaveLength(1)

		// The last one leaves.
		await send(crew, 1, [
			{ ...from(300), seconds: 50 },
			{ ...from(300), seconds: 60 },
		])
		await send(crew, 0, [{ ...from(300), seconds: 65 }])
		const dispatches = await dispatchesOf(crew)
		expect(dispatches).toHaveLength(2)
		expect(dispatches[1]?.startedAt).toEqual(crew.at(60))
	})
})

describe('SOS of a dispersed crew', () => {
	it('carries the position and battery of the person who sends it', async () => {
		const crew = await dispersedCrew(3)
		await send(crew, 1, [{ ...from(300, 180), seconds: 5, batteryLevel: 90 }])
		await send(crew, 2, [{ ...from(300, 180), seconds: 6, batteryLevel: 80 }])
		await send(crew, 0, [{ ...from(600), seconds: 7, batteryLevel: 15 }])

		const alert = await crew.callers[0].alert.raiseSos({ operationId: crew.operation.id })
		expect(alert.lastLat).toBeCloseTo(from(600).lat, 6)
		expect(alert.lastCapturedAt).toEqual(crew.at(7))
		expect(alert.lastBatteryLevel).toBe(15)
	})

	it('falls back to the Moyen when that person has no reading on it', async () => {
		const crew = await dispersedCrew(2)
		await send(crew, 1, [{ ...from(300), seconds: 5, batteryLevel: 70 }])

		const alert = await crew.callers[0].alert.raiseSos({ operationId: crew.operation.id })
		expect(alert.lastLat).toBeCloseTo(from(300).lat, 6)
		expect(alert.lastBatteryLevel).toBe(70)
	})
})
