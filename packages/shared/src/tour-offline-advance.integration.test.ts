import {
	asc,
	assignments,
	db,
	eq,
	operationMembers,
	operations,
	poiAssignments,
	pool,
	positions,
	tourStops,
} from '@faufil/db'
// « Naviguer vers le point suivant » made without network, sent later by
// the App Terrain's queue with the future Dépêche's id, the POI it went to, the Dépêche it left
// and when. The server has the last word: what changed during the cut decides what the gesture
// becomes. Positions are fed through `recomputeAssetPosition`, as tour-departure does.
import { TOUR_GESTURE_ABANDONED } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { recomputeAssetPosition } from './realtime'
import { POI, reading, soloCrewDispatch } from './testing/arrival-push-fixture'
import { createCaller, defaultPoiTypeId, signUpAndAuthenticate } from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const AT_A = POI
const AWAY_FROM_A = { lat: 48.8509, lon: 2.35 } // past 75 m from A, short of B
const B = { lat: 48.853, lon: 2.35 }
const C = { lat: 48.856, lon: 2.35 }

type Point = { lat: number; lon: number }
type Setup = Awaited<ReturnType<typeof tourSetup>>

// A crew of one dispatched to A, with B then C planned behind it.
async function tourSetup(options: { autoAdvance?: boolean; minutesAgo?: number } = {}) {
	const setup = await soloCrewDispatch()
	const caller = createCaller(setup.ctx)
	const poiTypeId = await defaultPoiTypeId(setup.ctx, setup.operation.id)
	const makePoi = (name: string, point: Point) =>
		caller.poi.create({ operationId: setup.operation.id, name, poiTypeId, ...point })
	const stops = [await makePoi('B', B), await makePoi('C', C)]
	for (const poi of stops) await caller.tour.addStop({ assetId: setup.asset.id, poiId: poi.id })
	if (!options.autoAdvance) {
		await caller.operation.update({ id: setup.operation.id, tourAutoAdvanceEnabled: false })
	}
	// Started two hours ago: the cut is in the past, as on the phone.
	const start = new Date(Date.now() - (options.minutesAgo ?? 120) * 60_000)
	await db
		.update(poiAssignments)
		.set({ startedAt: start })
		.where(eq(poiAssignments.id, setup.dispatch.id))
	await db.update(tourStops).set({ createdAt: start }).where(eq(tourStops.assetId, setup.asset.id))
	await db
		.update(assignments)
		.set({ startedAt: new Date(start.getTime() - 60_000) })
		.where(eq(assignments.assetId, setup.asset.id))
	const at = (seconds: number) => new Date(start.getTime() + seconds * 1000)
	return { ...setup, caller, makePoi, stops, at }
}

// The phone's queue, as `outbox-send.ts` sends it: dates cross the wire as ISO strings.
function advance(setup: Setup, gesture: { id: string; poiId: string; from: string; at: number }) {
	return setup.caller.tour.advance({
		assetId: setup.asset.id,
		id: gesture.id,
		poiId: gesture.poiId,
		fromDispatchId: gesture.from,
		startedAt: setup.at(gesture.at).toISOString() as unknown as Date,
	})
}
function arrive(setup: Setup, id: string, at: number) {
	return setup.caller.poiAssignment.markArrived({
		id,
		detected: true,
		capturedAt: setup.at(at).toISOString() as unknown as Date,
	})
}

async function send(setup: Setup, readings: Array<[Point, number]>) {
	const rows = readings.map(([point, seconds]) => ({ ...point, capturedAt: setup.at(seconds) }))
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

const abandonedError = { code: 'CONFLICT', message: TOUR_GESTURE_ABANDONED }

describe('« Naviguer » queued without network', () => {
	it('three steps replayed in order: three Dépêches and three arrivals, each at its own time', async () => {
		const setup = await tourSetup()
		const [b, c] = setup.stops.map((poi) => poi.id)
		const toB = crypto.randomUUID()
		const toC = crypto.randomUUID()
		// What the queue holds after a cut, in order.
		await arrive(setup, setup.dispatch.id, 60)
		await advance(setup, { id: toB, poiId: b ?? '', from: setup.dispatch.id, at: 90 })
		await arrive(setup, toB, 600)
		await advance(setup, { id: toC, poiId: c ?? '', from: toB, at: 700 })
		await arrive(setup, toC, 1200)

		const rows = await dispatchesOf(setup)
		expect(rows.map((row) => [row.id, row.poiId])).toEqual([
			[setup.dispatch.id, setup.dispatch.poiId],
			[toB, b],
			[toC, c],
		])
		expect(rows.map((row) => row.arrivedAt?.toISOString())).toEqual(
			[60, 600, 1200].map((seconds) => setup.at(seconds).toISOString()),
		)
		expect(rows.slice(1).map((row) => row.startedAt.toISOString())).toEqual(
			[90, 700].map((seconds) => setup.at(seconds).toISOString()),
		)
		expect(await plannedPoiIds(setup)).toEqual([])
	})

	it('a resend lands on the same Dépêche and skips no point', async () => {
		const setup = await tourSetup()
		const [b, c] = setup.stops.map((poi) => poi.id)
		const toB = crypto.randomUUID()
		await arrive(setup, setup.dispatch.id, 60)
		const gesture = { id: toB, poiId: b ?? '', from: setup.dispatch.id, at: 90 }
		const first = await advance(setup, gesture)
		const again = await advance(setup, gesture)

		expect(again.id).toBe(first.id)
		expect((await dispatchesOf(setup)).map((row) => row.id)).toEqual([setup.dispatch.id, toB])
		expect(await plannedPoiIds(setup)).toEqual([c])
	})

	it('keeps an arrival in the past: never in the future, never before its Dépêche', async () => {
		const setup = await tourSetup()
		await setup.caller.poiAssignment.markArrived({
			id: setup.dispatch.id,
			capturedAt: new Date(Date.now() + 3_600_000).toISOString() as unknown as Date,
		})
		const [row] = await dispatchesOf(setup)
		expect(row?.arrivedAt?.getTime()).toBeLessThanOrEqual(Date.now())

		const early = await tourSetup()
		await arrive(early, early.dispatch.id, -3600)
		const [earlyRow] = await dispatchesOf(early)
		expect(earlyRow?.arrivedAt?.toISOString()).toBe(earlyRow?.startedAt.toISOString())
	})

	describe('the Tournée changed during the cut', () => {
		it('the POI moved to another rank: it becomes the Dépêche, the PC’s points before it stay', async () => {
			const setup = await tourSetup()
			const [b, c] = setup.stops.map((poi) => poi.id)
			const added = await setup.makePoi('Ajouté', { lat: 48.852, lon: 2.35 })
			await setup.caller.tour.addStop({ assetId: setup.asset.id, poiId: added.id })
			const stops = await db.select().from(tourStops).where(eq(tourStops.assetId, setup.asset.id))
			const idOf = (poiId: string | undefined) => stops.find((stop) => stop.poiId === poiId)?.id
			await setup.caller.tour.reorder({
				assetId: setup.asset.id,
				stopIds: [idOf(added.id), idOf(b), idOf(c)].map((id) => id ?? ''),
			})
			await arrive(setup, setup.dispatch.id, 60)

			const row = await advance(setup, {
				id: crypto.randomUUID(),
				poiId: b ?? '',
				from: setup.dispatch.id,
				at: 90,
			})
			expect(row.poiId).toBe(b)
			expect(await plannedPoiIds(setup)).toEqual([added.id, c])
		})

		it('the POI was removed from the Tournée: the gesture is dropped', async () => {
			const setup = await tourSetup()
			const [b, c] = setup.stops.map((poi) => poi.id)
			const stops = await db.select().from(tourStops).where(eq(tourStops.assetId, setup.asset.id))
			await setup.caller.tour.removeStop({ id: stops.find((stop) => stop.poiId === b)?.id ?? '' })
			await arrive(setup, setup.dispatch.id, 60)

			await expect(
				advance(setup, {
					id: crypto.randomUUID(),
					poiId: b ?? '',
					from: setup.dispatch.id,
					at: 90,
				}),
			).rejects.toMatchObject(abandonedError)
			expect((await dispatchesOf(setup)).map((row) => row.id)).toEqual([setup.dispatch.id])
			expect(await plannedPoiIds(setup)).toEqual([c])
		})

		it('the PC replaced the Dépêche: the gesture is dropped', async () => {
			const setup = await tourSetup()
			const [b] = setup.stops.map((poi) => poi.id)
			await arrive(setup, setup.dispatch.id, 60)
			const elsewhere = await setup.makePoi('Ailleurs', { lat: 48.86, lon: 2.35 })
			const replaced = await setup.caller.poiAssignment.assign({
				poiId: elsewhere.id,
				assetId: setup.asset.id,
			})

			await expect(
				advance(setup, {
					id: crypto.randomUUID(),
					poiId: b ?? '',
					from: setup.dispatch.id,
					at: 90,
				}),
			).rejects.toMatchObject(abandonedError)
			const rows = await dispatchesOf(setup)
			expect(rows.map((row) => row.id)).toEqual([setup.dispatch.id, replaced.id])
			expect(rows[1]?.endedAt).toBeNull()
		})

		it('the server already made the passage: the gesture gets that Dépêche', async () => {
			const setup = await tourSetup({ autoAdvance: true, minutesAgo: 4 })
			const [b] = setup.stops.map((poi) => poi.id)
			await send(setup, [
				[AT_A, 60],
				[AT_A, 70],
			])
			await send(setup, [
				[AWAY_FROM_A, 80],
				[AWAY_FROM_A, 90],
			])
			const [, passage] = await dispatchesOf(setup)
			expect(passage?.poiId).toBe(b)

			await arrive(setup, setup.dispatch.id, 60)
			const row = await advance(setup, {
				id: crypto.randomUUID(),
				poiId: b ?? '',
				from: setup.dispatch.id,
				at: 75,
			})
			expect(row.id).toBe(passage?.id)
			expect(await dispatchesOf(setup)).toHaveLength(2)
		})

		it('Paused: refused, as without the queue', async () => {
			const setup = await tourSetup()
			const [b] = setup.stops.map((poi) => poi.id)
			await arrive(setup, setup.dispatch.id, 60)
			await setup.caller.asset.setMyStatus({
				operationId: setup.operation.id,
				statusId: await pauseStatusId(setup),
			})
			await expect(
				advance(setup, {
					id: crypto.randomUUID(),
					poiId: b ?? '',
					from: setup.dispatch.id,
					at: 90,
				}),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		})

		it('the Operation was closed: refused, as without the queue', async () => {
			const setup = await tourSetup()
			const [b] = setup.stops.map((poi) => poi.id)
			await arrive(setup, setup.dispatch.id, 60)
			await db
				.update(operations)
				.set({ status: 'CLOSED' })
				.where(eq(operations.id, setup.operation.id))
			const gesture = { id: crypto.randomUUID(), poiId: b ?? '', from: setup.dispatch.id, at: 90 }
			await expect(advance(setup, gesture)).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		})

		it('the crew member moved to another Moyen: refused, as without the queue', async () => {
			const setup = await tourSetup()
			const [b] = setup.stops.map((poi) => poi.id)
			const { ctx, userId } = await signUpAndAuthenticate()
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				...{ operationId: setup.operation.id, userId, organizationId: setup.org.id },
				role: 'MEMBER',
			})
			const assign = (assetId: string) =>
				setup.caller.assignment.assign({ operationId: setup.operation.id, userId, assetId })
			await assign(setup.asset.id)
			await arrive(setup, setup.dispatch.id, 60)
			const other = await setup.caller.asset.create({
				name: 'Autre moyen',
				...{ assetTypeId: setup.asset.assetTypeId, statusId: setup.asset.statusId },
				...{ organizationId: setup.org.id, operationId: setup.operation.id },
			})
			await assign(other.id)
			const member = { ...setup, caller: createCaller(ctx) }
			const gesture = { id: crypto.randomUUID(), poiId: b ?? '', from: setup.dispatch.id, at: 90 }
			await expect(advance(member, gesture)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})
	})

	it('positions before the queue, or after it: the same Dépêches and arrivals', async () => {
		const run = async (positionsFirst: boolean) => {
			const setup = await tourSetup({ autoAdvance: true, minutesAgo: 4 })
			const [b] = setup.stops.map((poi) => poi.id)
			const trip: Array<Array<[Point, number]>> = [
				[
					[AT_A, 60],
					[AT_A, 70],
				],
				[
					[AWAY_FROM_A, 80],
					[AWAY_FROM_A, 90],
				],
				[
					[B, 200],
					[B, 210],
				],
			]
			const positions = async () => {
				for (const batch of trip) await send(setup, batch)
			}
			// The phone's queue: the reached head, « Naviguer » to B, the arrival at B. An
			// answer that names another Dépêche replaces the phone's id in what follows.
			const queue = async () => {
				await arrive(setup, setup.dispatch.id, 60)
				const row = await advance(setup, {
					id: crypto.randomUUID(),
					poiId: b ?? '',
					from: setup.dispatch.id,
					at: 80,
				})
				await arrive(setup, row.id, 200)
			}
			if (positionsFirst) {
				await positions()
				await queue()
			} else {
				await queue()
				await positions()
			}
			// Each POI by its place in the Tournée (A, B, C), the two runs having their own.
			const order = [setup.dispatch.poiId, ...setup.stops.map((poi) => poi.id)]
			const since = (date: Date | null) => date && date.getTime() - setup.at(0).getTime()
			const rows = await dispatchesOf(setup)
			return {
				dispatches: rows.map((row) => ({
					poi: order.indexOf(row.poiId),
					arrivedAt: since(row.arrivedAt),
					ended: row.endedAt !== null,
				})),
				planned: (await plannedPoiIds(setup)).map((poiId) => order.indexOf(poiId)),
			}
		}
		const before = await run(true)
		const after = await run(false)
		expect(before.dispatches.map((row) => row.poi)).toEqual([0, 1])
		expect(before).toEqual(after)
	})
})

async function pauseStatusId(setup: Setup) {
	const statuses = await setup.caller.assetStatus.list({ operationId: setup.operation.id })
	const pause = statuses.find((status) => status.code === 'unavailable')
	if (!pause) throw new Error('no pause status')
	return pause.id
}
