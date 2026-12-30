// A Moyen fed by several phones or Trackers, through the real
// recompute: readings straight in `positions`, `recomputeAssetPosition` called with an
// explicit `now`, the result read back from `asset_positions` and its history.
import {
	and,
	assetPositionHistory,
	assetPositions,
	assignments,
	db,
	eq,
	operationMembers,
	poiAssignmentRoutes,
	pool,
	positions,
	trackers,
} from '@faufil/db'
import { generateId, haversineDistanceMeters } from '@faufil/domain'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { loadAssetContributors } from './asset-position-contributors'
import { resolveCrewApartness } from './crew-apartness'
import { recomputeAssetPosition } from './realtime'
import { routingProvider } from './routing'
import { countPoolQueries } from './testing/count-pool-queries'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
	waitFor,
	waitForTerminalRoute,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const METERS_PER_DEGREE_LAT = 111_320
const BASE = { lat: 44.75, lon: 5.37 }
const north = (meters: number) => BASE.lat + meters / METERS_PER_DEGREE_LAT

// A Moyen with `size` people assigned to it.
async function crew(size: number) {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	const userIds = [userId]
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
	}
	for (const id of userIds) {
		await caller.assignment.assign({ operationId: operation.id, userId: id, assetId: asset.id })
	}
	return { ctx, caller, operation, asset, userIds }
}

interface Reading {
	userId?: string
	trackerId?: string
	lat: number
	lon?: number
	at: Date
	speed?: number | null
}

async function insertReadings(operationId: string, assetId: string, readings: Array<Reading>) {
	await db.insert(positions).values(
		readings.map((reading) => ({
			id: generateId(),
			operationId,
			assetId,
			userId: reading.userId ?? null,
			trackerId: reading.trackerId ?? null,
			lat: reading.lat,
			lon: reading.lon ?? BASE.lon,
			accuracy: 10,
			heading: reading.speed ? 0 : null,
			speed: reading.speed ?? null,
			capturedAt: reading.at,
		})),
	)
}

async function currentPositionOf(assetId: string) {
	const [row] = await db.select().from(assetPositions).where(eq(assetPositions.assetId, assetId))
	return row
}

const minutesBefore = (now: Date, minutes: number) => new Date(now.getTime() - minutes * 60_000)

describe('a silent contributor', () => {
	it('keeps its place when it was apart: the Moyen is the centre, with no heading or speed', async () => {
		const { operation, asset, userIds } = await crew(2)
		const now = new Date()
		await insertReadings(operation.id, asset.id, [
			{ userId: userIds[0], lat: north(1000), at: minutesBefore(now, 5) },
			{ userId: userIds[1], lat: north(0), at: now, speed: 1 },
		])

		await recomputeAssetPosition(asset.id, operation.id, { now })

		const positioned = await currentPositionOf(asset.id)
		expect(positioned?.lat).toBeCloseTo(north(500), 7)
		expect(positioned?.heading).toBeNull()
		expect(positioned?.speed).toBeNull()
	})

	it('leaves after 30 minutes behind the latest reading', async () => {
		const { operation, asset, userIds } = await crew(2)
		const now = new Date()
		await insertReadings(operation.id, asset.id, [
			{ userId: userIds[0], lat: north(1000), at: minutesBefore(now, 31) },
			{ userId: userIds[1], lat: north(0), at: now },
		])

		await recomputeAssetPosition(asset.id, operation.id, { now })

		expect((await currentPositionOf(asset.id))?.lat).toBe(north(0))
	})

	it('a Tracker whose binding has ended does not keep its place', async () => {
		for (const ended of [false, true]) {
			const { operation, asset, userIds } = await crew(1)
			const trackerId = crypto.randomUUID()
			await db.insert(trackers).values({
				id: trackerId,
				operationId: operation.id,
				kind: 'fake',
				label: 'Balise',
				secretHash: crypto.randomUUID(),
				assetId: asset.id,
				endedAt: ended ? new Date() : null,
			})
			const now = new Date()
			await insertReadings(operation.id, asset.id, [
				{ trackerId, lat: north(1000), at: minutesBefore(now, 5) },
				{ userId: userIds[0], lat: north(0), at: now },
			])

			await recomputeAssetPosition(asset.id, operation.id, { now })

			expect((await currentPositionOf(asset.id))?.lat).toBeCloseTo(ended ? north(0) : north(500), 7)
		}
	})
})

describe('crew membership', () => {
	it('a person removed from the Moyen no longer counts at the next recompute', async () => {
		const { operation, asset, userIds } = await crew(2)
		const now = new Date()
		await insertReadings(operation.id, asset.id, [
			{ userId: userIds[0], lat: north(1000), at: now },
			{ userId: userIds[1], lat: north(0), at: now },
		])
		await recomputeAssetPosition(asset.id, operation.id, { now })
		expect((await currentPositionOf(asset.id))?.lat).toBeCloseTo(north(500), 7)

		await db
			.update(assignments)
			.set({ endedAt: new Date() })
			.where(and(eq(assignments.assetId, asset.id), eq(assignments.userId, userIds[0])))
		const later = new Date(now.getTime() + 5000)
		await insertReadings(operation.id, asset.id, [{ userId: userIds[1], lat: north(0), at: later }])
		await recomputeAssetPosition(asset.id, operation.id, { now: later })

		expect((await currentPositionOf(asset.id))?.lat).toBe(north(0))
	})
})

describe('a lot sent after a gap', () => {
	// `other`: how the second phone sent all along; `lot`: what the first one sends now.
	const cases = [
		{
			name: 'sent at the end of the gap',
			minutesAgo: 10,
			other: { every: 5, count: 120 },
			lot: { every: 5, count: 120 },
		},
		{
			// 30 minutes late, while the other phone sent every 2 s: its readings near the
			// lot are far from its latest ones.
			name: 'sent 30 minutes late',
			minutesAgo: 40,
			other: { every: 2, count: 1200 },
			lot: { every: 5, count: 100 },
		},
	]
	for (const { name, minutesAgo, other, lot: lotShape } of cases) {
		it(`gives a trail with no zigzag between two phones of the same car (${name})`, async () => {
			const { operation, asset, userIds } = await crew(2)
			const SPEED = 25
			const start = minutesBefore(new Date(), minutesAgo)
			const carAt = (seconds: number) => north(SPEED * seconds)
			// The second phone sits 20 m to the east of the first: each trail point shows
			// whether both counted.
			const east20m = BASE.lon + 20 / (METERS_PER_DEGREE_LAT * Math.cos((BASE.lat * Math.PI) / 180))
			const readings = (
				userId: string,
				shape: { every: number; count: number },
				offset: number,
				lon = BASE.lon,
			) =>
				Array.from({ length: shape.count }, (_, i) => {
					const seconds = i * shape.every + offset
					return {
						userId,
						lat: carAt(seconds),
						lon,
						at: new Date(start.getTime() + seconds * 1000),
						speed: SPEED,
					}
				})
			await insertReadings(operation.id, asset.id, readings(userIds[1], other, 0, east20m))
			const lot = readings(userIds[0], lotShape, 1)
			await insertReadings(operation.id, asset.id, lot)

			await recomputeAssetPosition(asset.id, operation.id, {
				batch: {
					emitterUserId: userIds[0],
					emitterTrackerId: null,
					readings: lot.map((r) => ({
						lat: r.lat,
						lon: BASE.lon,
						accuracy: 10,
						heading: 0,
						speed: SPEED,
						capturedAt: r.at,
					})),
				},
			})

			const trail = await db
				.select()
				.from(assetPositionHistory)
				.where(eq(assetPositionHistory.assetId, asset.id))
				.orderBy(assetPositionHistory.capturedAt)
			expect(trail).toHaveLength(lot.length)
			for (const point of trail) {
				const seconds = (point.capturedAt.getTime() - start.getTime()) / 1000
				expect(haversineDistanceMeters(point, { lat: carAt(seconds), lon: BASE.lon })).toBeLessThan(
					50,
				)
				expect(point.lon).toBeGreaterThan(BASE.lon)
			}
		})
	}
})

describe('a dispersed crew and its route', () => {
	it('does not trigger the deviation recompute; gathered again, it does', async () => {
		const { ctx, caller, operation, asset, userIds } = await crew(2)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.3,
		})
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.8,
			lon: 2.3,
		})
		const routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValue({
			status: 'ok',
			geometry: {
				type: 'LineString',
				coordinates: [
					[2.3, 48.8],
					[2.3, 48.85],
				],
			},
			durationSeconds: 300,
			distanceMeters: 5560,
			steps: [],
		})
		try {
			const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			await waitForTerminalRoute(dispatch.id)
			expect(routeSpy).toHaveBeenCalledTimes(1)

			// 1.5 km apart, their centre 100 m off the route.
			const now = new Date()
			await insertReadings(operation.id, asset.id, [
				{ userId: userIds[0], lat: 48.825, lon: 2.2914, at: now },
				{ userId: userIds[1], lat: 48.825, lon: 2.3114, at: now },
			])
			await recomputeAssetPosition(asset.id, operation.id, { now })
			await new Promise((resolve) => setTimeout(resolve, 500))
			expect(routeSpy).toHaveBeenCalledTimes(1)

			// Together, 100 m off the route.
			const later = new Date(now.getTime() + 5000)
			await insertReadings(operation.id, asset.id, [
				{ userId: userIds[0], lat: 48.825, lon: 2.3014, at: later },
				{ userId: userIds[1], lat: 48.825, lon: 2.3014, at: later },
			])
			await recomputeAssetPosition(asset.id, operation.id, { now: later })
			await waitFor(async () => {
				const rows = await db
					.select()
					.from(poiAssignmentRoutes)
					.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
				return rows.length >= 4 ? rows : undefined
			})
			expect(routeSpy).toHaveBeenCalledTimes(2)
		} finally {
			routeSpy.mockRestore()
		}
	})
})

describe('queries per recompute', () => {
	// Only `run`'s queries: a position from another test process can recompute mid-count.
	async function countQueries<T>(run: () => Promise<T>): Promise<{ result: T; queries: number }> {
		let result: T | undefined
		const queries = await countPoolQueries(async () => {
			result = await run()
		})
		return { result: result as T, queries }
	}

	it('stays at one per contributor when nobody is silent, and pays the silent once', async () => {
		const { operation, asset, userIds } = await crew(2)
		const now = new Date()
		await insertReadings(operation.id, asset.id, [
			{ userId: userIds[0], lat: north(0), at: minutesBefore(now, 0.5) },
			{ userId: userIds[0], lat: north(5), at: now },
			{ userId: userIds[1], lat: north(10), at: now },
		])

		// Assignments, one per person, and the Trackers.
		const loaded = await countQueries(() =>
			loadAssetContributors(asset.id, operation.id, now, {
				window: { since: minutesBefore(now, 2) },
			}),
		)
		expect(loaded.queries).toBe(1 + userIds.length + 1)
		expect(loaded.result.find((c) => c.userId === userIds[0])?.readings).toHaveLength(2)
		const live = await countQueries(() => resolveCrewApartness(asset.id, loaded.result, now))
		expect(live.queries).toBe(0)

		// Five minutes on, the first person has said nothing more.
		const later = new Date(now.getTime() + 5 * 60_000)
		await insertReadings(operation.id, asset.id, [
			{ userId: userIds[1], lat: north(10), at: later },
		])
		const contributors = await loadAssetContributors(asset.id, operation.id, later)
		const first = await countQueries(() => resolveCrewApartness(asset.id, contributors, later))
		expect(first.queries).toBeGreaterThan(0)
		const again = await countQueries(() => resolveCrewApartness(asset.id, contributors, later))
		expect(again.queries).toBe(0)
	})
})
