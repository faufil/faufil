// « Passer seul au POI suivant »: the server moves a Moyen on to its next
// planned POI when it leaves the POI it reached. Drives `recomputeAssetPosition` directly, like
// poi-arrival-notification.integration.test.ts, rather than a real MQTT publish.
import {
	and,
	asc,
	assetStatusDefinitions,
	assets,
	db,
	eq,
	logEntries,
	operations,
	poiAssignments,
	pool,
	positions,
	tourStops,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { recomputeAssetPosition } from './realtime'
import {
	POI,
	codesPushedTo,
	reading,
	recordingTransport,
	soloCrewDispatch,
	withDispatcher,
} from './testing/arrival-push-fixture'
import { createCaller, defaultPoiTypeId, waitFor } from './testing/router-harness'
import { checkTourDepartureOnRecompute } from './tour-departure'

afterAll(async () => {
	await pool.end()
})

const AT_A = POI
const AT_60_M = { lat: 48.85054, lon: 2.35 } // between 50 and 75 m from A
const AT_100_M = { lat: 48.8509, lon: 2.35 } // past 75 m from A, ~230 m short of B
const B = { lat: 48.853, lon: 2.35 }
const C = { lat: 48.856, lon: 2.35 }

type Point = { lat: number; lon: number }
type Setup = Awaited<ReturnType<typeof tourSetup>>

// A crew of one dispatched to A, with B (then C) planned behind it.
async function tourSetup(options: { disabled?: true; stops?: Point[] } = {}) {
	const setup = await soloCrewDispatch()
	const caller = createCaller(setup.ctx)
	const poiTypeId = await defaultPoiTypeId(setup.ctx, setup.operation.id)
	const stops = []
	for (const [index, point] of (options.stops ?? [B, C]).entries()) {
		const poi = await caller.poi.create({
			operationId: setup.operation.id,
			name: `Point ${index + 2}`,
			poiTypeId,
			...point,
		})
		await caller.tour.addStop({ assetId: setup.asset.id, poiId: poi.id })
		stops.push(poi)
	}
	if (options.disabled) {
		await caller.operation.update({ id: setup.operation.id, tourAutoAdvanceEnabled: false })
	}
	const [row] = await db
		.select()
		.from(poiAssignments)
		.where(eq(poiAssignments.id, setup.dispatch.id))
	const start = row?.startedAt ?? new Date()
	return {
		...setup,
		caller,
		stops,
		at: (seconds: number) => new Date(start.getTime() + seconds * 1000),
	}
}

// Persists the batch (as the MQTT ingestion does) and recomputes with it. `redelivered`: the
// same lot again, as a broker redelivery brings it (already stored, recomputed again).
async function send(setup: Setup, readings: Array<[Point, number]>, redelivered = false) {
	const rows = readings.map(([point, seconds]) => ({ ...point, capturedAt: setup.at(seconds) }))
	if (!redelivered) await persist(setup, rows)
	await recomputeAssetPosition(setup.asset.id, setup.operation.id, {
		batch: {
			emitterUserId: setup.userId,
			emitterTrackerId: null,
			readings: rows.map((row) => reading(row, row.capturedAt)),
		},
	})
	// The arrival and departure checks are fire-and-forget off the recompute.
	await new Promise((resolve) => setTimeout(resolve, 500))
}

async function persist(setup: Setup, rows: Array<Point & { capturedAt: Date }>) {
	await db.insert(positions).values(
		rows.map((row) => ({
			id: crypto.randomUUID(),
			operationId: setup.operation.id,
			assetId: setup.asset.id,
			userId: setup.userId,
			trackerId: null,
			lat: row.lat,
			lon: row.lon,
			accuracy: 10,
			heading: null,
			speed: null,
			batteryLevel: null,
			capturedAt: row.capturedAt,
		})),
	)
}

async function dispatchesOf(setup: Setup) {
	return db
		.select()
		.from(poiAssignments)
		.where(eq(poiAssignments.assetId, setup.asset.id))
		.orderBy(asc(poiAssignments.createdAt))
}

async function plannedPoiIds(setup: Setup) {
	const rows = await db
		.select({ poiId: tourStops.poiId })
		.from(tourStops)
		.where(eq(tourStops.assetId, setup.asset.id))
		.orderBy(asc(tourStops.rank))
	return rows.map((row) => row.poiId)
}

async function stopIdOf(setup: Setup, poiId: string) {
	const [row] = await db
		.select({ id: tourStops.id })
		.from(tourStops)
		.where(and(eq(tourStops.assetId, setup.asset.id), eq(tourStops.poiId, poiId)))
	return row?.id
}

async function statusCode(setup: Setup) {
	const [row] = await db
		.select({ code: assetStatusDefinitions.code })
		.from(assets)
		.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
		.where(eq(assets.id, setup.asset.id))
	return row?.code
}

async function setStatus(setup: Setup, code: 'unavailable' | 'out_of_service') {
	const [definition] = await db
		.select({ id: assetStatusDefinitions.id })
		.from(assetStatusDefinitions)
		.where(
			and(
				eq(assetStatusDefinitions.operationId, setup.operation.id),
				eq(assetStatusDefinitions.code, code),
			),
		)
	if (!definition) throw new Error(`no ${code} status`)
	await db.update(assets).set({ statusId: definition.id }).where(eq(assets.id, setup.asset.id))
}

// Arrival at A, a while on site, then two readings past 75 m.
const ARRIVE_AND_STAY: Array<[Point, number]> = [
	[AT_A, 10],
	[AT_A, 20],
]
const LEAVE: Array<[Point, number]> = [
	[AT_100_M, 30],
	[AT_100_M, 40],
]

async function expectNoPassage(setup: Setup) {
	const dispatches = await dispatchesOf(setup)
	expect(dispatches.map((row) => row.poiId)).toEqual([setup.dispatch.poiId])
	expect(await plannedPoiIds(setup)).toEqual(setup.stops.map((poi) => poi.id))
}

describe('passage to the next POI on leaving the reached one', () => {
	it('does nothing once switched off by hand: the arrival waits for the gesture', async () => {
		const setup = await tourSetup({ disabled: true })
		await send(setup, ARRIVE_AND_STAY)
		await send(setup, LEAVE)

		await expectNoPassage(setup)
		expect(await statusCode(setup)).toBe('active')
	})

	it('keeps the Moyen Actif on site, then sends it En route to the first planned POI when it leaves', async () => {
		const setup = await tourSetup()
		await send(setup, ARRIVE_AND_STAY)
		expect(await statusCode(setup)).toBe('active')
		await expectNoPassage(setup)

		await send(setup, LEAVE)

		const [left, next] = await dispatchesOf(setup)
		expect(left?.arrivedAt).not.toBeNull()
		expect(next?.poiId).toBe(setup.stops[0]?.id)
		expect(next?.endedAt).toBeNull()
		expect(next?.startedAt.toISOString()).toBe(setup.at(40).toISOString())
		expect(await plannedPoiIds(setup)).toEqual([setup.stops[1]?.id])
		expect(await statusCode(setup)).toBe('en_route')

		const entries = await db
			.select({ content: logEntries.content })
			.from(logEntries)
			.where(
				and(eq(logEntries.operationId, setup.operation.id), eq(logEntries.code, 'TOUR_UPDATED')),
			)
		expect(entries.map((entry) => entry.content).join('\n')).toContain('passage automatique')
	})

	it('needs two readings past 75 m in a row: one, or readings between 50 and 75 m, start nothing', async () => {
		const setup = await tourSetup()
		await send(setup, ARRIVE_AND_STAY)
		await send(setup, [[AT_100_M, 30]])
		await send(setup, [
			[AT_60_M, 40],
			[AT_60_M, 50],
			[AT_100_M, 60],
			[AT_60_M, 70],
		])

		await expectNoPassage(setup)
	})

	it('uses a departure once: a press on site leaves the next POI in place', async () => {
		const pressed = await tourSetup()
		await send(pressed, ARRIVE_AND_STAY)
		await pressed.caller.tour.advance({ assetId: pressed.asset.id })
		await send(pressed, LEAVE)
		expect((await dispatchesOf(pressed)).map((row) => row.poiId)).toEqual([
			pressed.dispatch.poiId,
			pressed.stops[0]?.id,
		])
	})

	it('uses a departure once: a redelivered lot skips no POI', async () => {
		const repeated = await tourSetup()
		await send(repeated, ARRIVE_AND_STAY)
		await send(repeated, LEAVE)
		await send(repeated, LEAVE, true)
		expect(await plannedPoiIds(repeated)).toEqual([repeated.stops[1]?.id])
	})

	it('uses a departure once: two checks at once skip no POI', async () => {
		const raced = await tourSetup({ disabled: true })
		await send(raced, ARRIVE_AND_STAY)
		await send(raced, LEAVE)
		await db
			.update(operations)
			.set({ tourAutoAdvanceEnabled: true })
			.where(eq(operations.id, raced.operation.id))
		const lot = LEAVE.map(([point, seconds]) => ({ ...point, capturedAt: raced.at(seconds) }))
		const results = await Promise.all([
			checkTourDepartureOnRecompute(raced.asset.id, lot, { userId: raced.userId }),
			checkTourDepartureOnRecompute(raced.asset.id, lot, { userId: raced.userId }),
		])
		expect(results.filter(Boolean)).toHaveLength(1)
		expect(await plannedPoiIds(raced)).toEqual([raced.stops[1]?.id])
	})

	it('does not move on after « Je suis arrivé » pressed from afar, without ever coming within 50 m', async () => {
		const setup = await tourSetup()
		await send(setup, [[AT_100_M, 5]])
		await setup.caller.poiAssignment.markArrived({ id: setup.dispatch.id })
		await send(setup, [
			[AT_100_M, 30],
			[AT_100_M, 40],
			[AT_100_M, 50],
		])

		await expectNoPassage(setup)
	})

	it.each(['unavailable', 'out_of_service'] as const)(
		'starts nothing with the Moyen %s',
		async (code) => {
			const setup = await tourSetup()
			await send(setup, ARRIVE_AND_STAY)
			await setStatus(setup, code)
			await send(setup, LEAVE)
			await expectNoPassage(setup)
		},
	)

	it('starts nothing after a cancelled Dépêche', async () => {
		const cancelled = await tourSetup()
		await cancelled.caller.poiAssignment.unassign({ id: cancelled.dispatch.id })
		await send(cancelled, [[AT_A, 10], ...LEAVE])
		await expectNoPassage(cancelled)
	})

	it('starts nothing in a closed Operation', async () => {
		const closed = await tourSetup()
		await send(closed, ARRIVE_AND_STAY)
		await db
			.update(operations)
			.set({ status: 'CLOSED' })
			.where(eq(operations.id, closed.operation.id))
		await send(closed, LEAVE)
		expect((await dispatchesOf(closed)).map((row) => row.poiId)).toEqual([closed.dispatch.poiId])
	})

	it('starts nothing with no planned POI at the departure, and a POI added later waits for the gesture', async () => {
		const setup = await tourSetup({ stops: [] })
		await send(setup, ARRIVE_AND_STAY)
		await send(setup, LEAVE)
		const poi = await setup.caller.poi.create({
			operationId: setup.operation.id,
			name: 'Ajouté après',
			poiTypeId: await defaultPoiTypeId(setup.ctx, setup.operation.id),
			...B,
		})
		const stop = await setup.caller.tour.addStop({ assetId: setup.asset.id, poiId: poi.id })
		// The readings are dated ahead of the clock: date the stop after the departure.
		await db
			.update(tourStops)
			.set({ createdAt: setup.at(45) })
			.where(eq(tourStops.id, stop.id))
		await send(setup, [[AT_100_M, 50]])

		expect((await dispatchesOf(setup)).map((row) => row.poiId)).toEqual([setup.dispatch.poiId])
		expect(await plannedPoiIds(setup)).toEqual([poi.id])
	})

	it('replays a batch sent after a dead zone in capture order: arrival, departure and the next arrival', async () => {
		const setup = await tourSetup({ stops: [B] })
		await send(setup, [
			[B, 70],
			[AT_A, 10],
			[AT_100_M, 30],
			[AT_A, 20],
			[AT_100_M, 40],
		])

		const [first, second] = await waitFor(async () => {
			const rows = await dispatchesOf(setup)
			return rows[1]?.arrivedAt ? rows : undefined
		})
		expect(first?.arrivedAt?.toISOString()).toBe(setup.at(10).toISOString())
		expect(second?.poiId).toBe(setup.stops[0]?.id)
		expect(second?.arrivedAt?.toISOString()).toBe(setup.at(70).toISOString())
	})

	it('tells the whole crew of the new destination, a crew of one included', async () => {
		const setup = await tourSetup()
		await send(setup, ARRIVE_AND_STAY)
		const transport = recordingTransport()
		await withDispatcher(transport, async () => {
			await send(setup, LEAVE)
			await waitFor(async () =>
				codesPushedTo(transport.calls, setup.address).includes('POI_ASSIGNMENT_CREATED')
					? true
					: undefined,
			)
		})
		expect(codesPushedTo(transport.calls, setup.address)).toContain('POI_ASSIGNMENT_CREATED')
		// Its own short note, and shown under the Moyen's trip notification.
		const created = transport.calls.find((call) => call.payload.code === 'POI_ASSIGNMENT_CREATED')
		expect(created?.payload).toMatchObject({
			autoAdvance: true,
			displayKey: `trip-${setup.asset.id}`,
			dispatchId: expect.any(String),
		})
	})

	it('starts nothing when the Moyen already has an active Dépêche', async () => {
		const setup = await tourSetup()
		await send(setup, ARRIVE_AND_STAY)
		const [, planned] = setup.stops
		if (!planned) throw new Error('no second stop')
		await setup.caller.tour.removeStop({ id: (await stopIdOf(setup, planned.id)) ?? '' })
		const detour = await setup.caller.poiAssignment.assign({
			poiId: planned.id,
			assetId: setup.asset.id,
		})
		await send(setup, LEAVE)

		const dispatches = await dispatchesOf(setup)
		expect(dispatches.map((row) => row.id)).toEqual([setup.dispatch.id, detour.id])
		expect(dispatches[1]?.endedAt).toBeNull()
		expect(await plannedPoiIds(setup)).toEqual([setup.stops[0]?.id])
	})

	it('moves on to the first POI planned by the departure, not one placed ahead of it later', async () => {
		const setup = await tourSetup()
		const [early, late] = setup.stops
		const lateStop = await stopIdOf(setup, late?.id ?? '')
		await db
			.update(tourStops)
			.set({ createdAt: setup.at(45) })
			.where(eq(tourStops.id, lateStop ?? ''))
		await setup.caller.tour.reorder({
			assetId: setup.asset.id,
			stopIds: [lateStop ?? '', (await stopIdOf(setup, early?.id ?? '')) ?? ''],
		})
		await send(setup, ARRIVE_AND_STAY)
		await send(setup, LEAVE)

		expect((await dispatchesOf(setup))[1]?.poiId).toBe(early?.id)
		expect(await plannedPoiIds(setup)).toEqual([late?.id])
	})

	it('does not replay a departure made before the option was switched on', async () => {
		const setup = await tourSetup({ disabled: true })
		await send(setup, ARRIVE_AND_STAY)
		await send(setup, LEAVE)
		await setup.caller.operation.update({ id: setup.operation.id, tourAutoAdvanceEnabled: true })
		await send(setup, [[AT_100_M, 50]])

		await expectNoPassage(setup)
	})
})
