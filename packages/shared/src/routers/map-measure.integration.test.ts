import {
	assetPositions,
	assetTypes,
	assets,
	db,
	eq,
	operationMembers,
	operations,
	pool,
} from '@faufil/db'
import type { RouteQuery, RouteResult, ZoneGeometry } from '@faufil/domain'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearMapMeasureCaches, measureMatrixProvider } from '../map-measure'
import { routingProvider } from '../routing'
import type { MatrixQuery, MatrixResult } from '../routing-matrix'
import { routeViaProvider } from '../routing-via'
import { addMeasureMember, setUpMeasureFixture, square } from '../testing/map-measure-fixture'
import {
	createCaller,
	createOperationWithAssetAs,
	defaultPoiTypeId,
	defaultZoneTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})
beforeEach(() => {
	clearMapMeasureCaches()
})
afterEach(() => {
	vi.restoreAllMocks()
})

// Along a meridian: 0.01° of latitude is 100 s and 1000 m. Only the cells asked are filled.
function mockMatrix(answer?: (query: MatrixQuery) => MatrixResult | null) {
	return vi.spyOn(measureMatrixProvider, 'matrix').mockImplementation(async (query) => {
		const given = answer?.(query)
		if (given) return given
		const sources = query.sources ?? query.locations.map((_, index) => index)
		const destinations = query.destinations ?? query.locations.map((_, index) => index)
		const grid = (scale: number) =>
			query.locations.map((from, row) =>
				query.locations.map((to, column) =>
					sources.includes(row) && destinations.includes(column)
						? Math.round(Math.abs(from.lat - to.lat) * scale)
						: null,
				),
			)
		return {
			status: 'ok',
			keys: query.locations.map((location) => location.key),
			durations: grid(10_000),
			distances: grid(100_000),
		}
	})
}

function mockDirections(durationOf: (query: RouteQuery) => number = () => 1234) {
	return vi.spyOn(routingProvider, 'route').mockImplementation(
		async (query): Promise<RouteResult> => ({
			status: 'ok',
			geometry: {
				type: 'LineString',
				coordinates: [
					[query.from.lon, query.from.lat],
					[query.to.lon, query.to.lat],
				],
			},
			durationSeconds: durationOf(query),
			distanceMeters: 999,
			steps: [],
		}),
	)
}

async function setUp() {
	const fixture = await setUpMeasureFixture()
	return { ...fixture, admin: createCaller(fixture.ctx) }
}

async function addMember(operationId: string, organizationId: string, role: string) {
	return createCaller(await addMeasureMember(operationId, organizationId, role))
}

describe('mapMeasure.travelTimes without a target', () => {
	it('gives each routable Moyen its trips toward every Moyen, one matrix per profile', async () => {
		const { admin, operation, walker, car1, car2, drone } = await setUp()
		const matrix = mockMatrix()
		const result = await admin.mapMeasure.travelTimes({ operationId: operation.id })
		if (result.status !== 'matrix') throw new Error(result.status)

		// The Moyen without a position is absent; each one says when its position was taken.
		expect(result.assets.map((asset) => asset.assetId)).toEqual([
			walker.id,
			car1.id,
			car2.id,
			drone.id,
		])
		expect(result.assets.every((asset) => asset.positionAt instanceof Date)).toBe(true)

		// Two profiles, two calls: their Moyens in rows, every Moyen in columns.
		expect(matrix).toHaveBeenCalledTimes(2)
		const asked = matrix.mock.calls.map(([query]) => ({
			profile: query.profile,
			sources: query.sources,
			destinations: query.destinations,
		}))
		expect(asked).toEqual(
			expect.arrayContaining([
				{ profile: 'pedestrian', sources: [0], destinations: [0, 1, 2, 3] },
				{ profile: 'vehicle', sources: [1, 2], destinations: [0, 1, 2, 3] },
			]),
		)

		const [walkerRow, car1Row, , droneRow] = result.rows
		expect(walkerRow).toMatchObject({ status: 'ok', slopeIgnored: true, avoidIgnored: false })
		expect(car1Row).toEqual({
			status: 'ok',
			slopeIgnored: false,
			avoidIgnored: false,
			trips: [
				{ durationSeconds: 200, distanceMeters: 2000 },
				{ durationSeconds: 0, distanceMeters: 0 },
				{ durationSeconds: 300, distanceMeters: 3000 },
				{ durationSeconds: 100, distanceMeters: 1000 },
			],
		})
		// A drone is a column, never a row.
		expect(droneRow).toEqual({ status: 'no_profile' })
	})

	it('asks one matrix per profile for 99 Moyens, and refuses more than 100', async () => {
		const { admin, operation, org, types, walker } = await setUp()
		const extra = Array.from({ length: 95 }, (_, index) => ({
			id: crypto.randomUUID(),
			name: `Moyen ${index}`,
			assetTypeId: types.car.id,
			organizationId: org.id,
			operationId: operation.id,
			statusId: walker.statusId,
		}))
		await db.insert(assets).values(extra)
		await db.insert(assetPositions).values(
			extra.map((asset, index) => ({
				assetId: asset.id,
				operationId: operation.id,
				lat: 45 + index / 1000,
				lon: 5.1,
				lastCapturedAt: new Date(),
			})),
		)
		// 99 placed Moyens: the 97 cars in rows, all 99 in columns (blocks: routing-matrix-blocks).
		const bodies: { sources: number[]; destinations: number[] }[] = []
		const fetchSpy = vi.spyOn(measureMatrixProvider, 'matrix')
		fetchSpy.mockImplementation(async (query) => {
			bodies.push({ sources: query.sources ?? [], destinations: query.destinations ?? [] })
			return { status: 'unavailable' }
		})
		const result = await admin.mapMeasure.travelTimes({ operationId: operation.id })
		expect(result.status).toBe('matrix')
		expect(bodies.find((body) => body.sources.length === 97)?.destinations).toHaveLength(99)

		await db.insert(assetPositions).values({
			assetId: (
				await admin.asset.create({
					name: 'Un de trop',
					assetTypeId: types.car.id,
					organizationId: org.id,
					operationId: operation.id,
					statusId: walker.statusId,
				})
			).id,
			operationId: operation.id,
			lat: 46,
			lon: 5,
			lastCapturedAt: new Date(),
		})
		await db.insert(assetPositions).values({
			assetId: (
				await admin.asset.create({
					name: 'Deux de trop',
					assetTypeId: types.car.id,
					organizationId: org.id,
					operationId: operation.id,
					statusId: walker.statusId,
				})
			).id,
			operationId: operation.id,
			lat: 46.1,
			lon: 5,
			lastCapturedAt: new Date(),
		})
		// 101 placed Moyens: refused before any call to ORS.
		fetchSpy.mockClear()
		expect(await admin.mapMeasure.travelTimes({ operationId: operation.id })).toEqual({
			status: 'too_many_assets',
			limit: 100,
		})
		expect(fetchSpy).not.toHaveBeenCalled()
	})

	it('makes one call to ORS for two identical requests within 30 s, from two workstations', async () => {
		const { admin, operation, org } = await setUp()
		const matrix = mockMatrix()
		const editor = await addMember(operation.id, org.id, 'EDITOR')
		const first = await admin.mapMeasure.travelTimes({ operationId: operation.id })
		const second = await editor.mapMeasure.travelTimes({ operationId: operation.id })
		expect(matrix).toHaveBeenCalledTimes(2) // one per profile, once
		expect(second).toEqual(first)
	})

	it('computes again once a Moyen moved more than 25 m', async () => {
		const { admin, operation, car1 } = await setUp()
		const matrix = mockMatrix()
		await admin.mapMeasure.travelTimes({ operationId: operation.id })
		await db.update(assetPositions).set({ lat: 45.03 }).where(eq(assetPositions.assetId, car1.id))
		await admin.mapMeasure.travelTimes({ operationId: operation.id })
		expect(matrix).toHaveBeenCalledTimes(4)
	})

	it('sends the interdite Zones and the dangerous POIs to ORS', async () => {
		const { ctx, admin, operation } = await setUp()
		await db
			.update(operations)
			.set({ dangerousPoiAvoidanceRadiusMeters: 100 })
			.where(eq(operations.id, operation.id))
		await admin.zone.create({
			operationId: operation.id,
			name: 'Barrage',
			type: 'interdite',
			zoneTypeId: await defaultZoneTypeId(ctx, operation.id),
			geometry: square(5.2, 45.2),
		})
		await admin.poi.create({
			operationId: operation.id,
			name: 'Éboulement',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 45.3,
			lon: 5.3,
			dangerous: true,
		})
		const matrix = mockMatrix()
		await admin.mapMeasure.travelTimes({ operationId: operation.id })
		expect(matrix).toHaveBeenCalledTimes(2)
		for (const [query] of matrix.mock.calls) {
			expect(query.avoidPolygons).toHaveLength(2)
			expect(query.avoidPolygons[0]).toEqual(square(5.2, 45.2))
		}
	})

	it('answers unavailable rows, not an error, when ORS is stopped', async () => {
		const { admin, operation } = await setUp()
		mockMatrix(() => ({ status: 'unavailable' }))
		const result = await admin.mapMeasure.travelTimes({ operationId: operation.id })
		if (result.status !== 'matrix') throw new Error(result.status)
		expect(result.rows.map((row) => row.status)).toEqual([
			'unavailable',
			'unavailable',
			'unavailable',
			'no_profile',
		])
	})

	it('computes without the zones, and says so, when ORS loses a point because of them', async () => {
		const { ctx, admin, operation } = await setUp()
		await admin.zone.create({
			operationId: operation.id,
			name: 'Barrage',
			type: 'interdite',
			zoneTypeId: await defaultZoneTypeId(ctx, operation.id),
			geometry: square(5.2, 45.2),
		})
		const matrix = mockMatrix((query) =>
			query.profile === 'vehicle' && query.avoidPolygons.length > 0
				? { status: 'unavailable', unreachablePoint: true }
				: null,
		)
		const result = await admin.mapMeasure.travelTimes({ operationId: operation.id })
		if (result.status !== 'matrix') throw new Error(result.status)
		expect(result.rows[0]).toMatchObject({ status: 'ok', avoidIgnored: false })
		expect(result.rows[1]).toMatchObject({ status: 'ok', avoidIgnored: true })
		expect(matrix).toHaveBeenCalledTimes(3)
	})
})

describe('mapMeasure.travelTimes toward a target', () => {
	it('ranks by the itinerary a Dépêche would show, slope included, without the target Moyen', async () => {
		const { ctx, admin, operation, walker, car1, car2, drone } = await setUp()
		const poi = await admin.poi.create({
			operationId: operation.id,
			name: 'Victime',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 45.04,
			lon: 5,
			dangerous: true,
		})
		await db
			.update(operations)
			.set({ dangerousPoiAvoidanceRadiusMeters: 100 })
			.where(eq(operations.id, operation.id))
		mockMatrix()
		// The matrix puts car2 first (100 s), but its itinerary is the longest.
		const directions = mockDirections((query) => (query.from.lat === 45.05 ? 900 : 400))
		const result = await admin.mapMeasure.travelTimes({
			operationId: operation.id,
			target: { kind: 'poi', poiId: poi.id },
		})
		if (result.status !== 'target') throw new Error(result.status)
		expect(result.assets.map((asset) => [asset.assetId, asset.status])).toEqual([
			[car1.id, 'ok'],
			[walker.id, 'ok'],
			[car2.id, 'ok'],
			[drone.id, 'no_profile'],
		])
		expect(result.assets[0]).toMatchObject({
			trip: { durationSeconds: 400, distanceMeters: 999 },
			slopeIgnored: false,
			geometry: { type: 'LineString' },
		})
		expect(result.nextCursor).toBeNull()

		// The same call to ORS as a Dépêche of car1 toward this POI.
		const measured = directions.mock.calls.find(([query]) => query.from.lat === 45.02)?.[0]
		expect(measured).toMatchObject({ profile: 'vehicle', to: { lat: 45.04, lon: 5 } })
		directions.mockClear()
		await admin.poiAssignment.assign({ poiId: poi.id, assetId: car1.id })
		await waitFor(async () => directions.mock.calls.length > 0)
		expect(measured).toEqual(directions.mock.calls[0]?.[0])
		expect(measured?.avoidPolygons).toEqual([]) // the dangerous POI aimed at is not avoided
	})

	it('leaves out the Moyen aimed at, and keeps the matrix value when its itinerary fails', async () => {
		const { admin, operation, walker, car1, car2 } = await setUp()
		mockMatrix()
		vi.spyOn(routingProvider, 'route').mockResolvedValue({ status: 'unavailable' })
		const result = await admin.mapMeasure.travelTimes({
			operationId: operation.id,
			assetIds: [walker.id, car1.id, car2.id],
			target: { kind: 'asset', assetId: car2.id },
		})
		if (result.status !== 'target') throw new Error(result.status)
		expect(result.assets.map((asset) => asset.assetId)).toEqual([car1.id, walker.id])
		expect(result.assets[1]).toMatchObject({
			trip: { durationSeconds: 500, distanceMeters: 5000 },
			geometry: null,
			slopeIgnored: true,
		})
	})

	it('routes 20 Moyens per page, then gives a cursor for the next ones', async () => {
		const { admin, operation, org, types, walker } = await setUp()
		const extra = Array.from({ length: 20 }, (_, index) => ({
			id: crypto.randomUUID(),
			name: `Moyen ${index}`,
			assetTypeId: types.car.id,
			organizationId: org.id,
			operationId: operation.id,
			statusId: walker.statusId,
		}))
		await db.insert(assets).values(extra)
		await db.insert(assetPositions).values(
			extra.map((asset, index) => ({
				assetId: asset.id,
				operationId: operation.id,
				lat: 45.1 + index / 100,
				lon: 5,
				lastCapturedAt: new Date(),
			})),
		)
		mockMatrix()
		const directions = mockDirections()
		const target = { kind: 'point' as const, lat: 45, lon: 5 }
		const first = await admin.mapMeasure.travelTimes({ operationId: operation.id, target })
		if (first.status !== 'target') throw new Error(first.status)
		expect(first.assets).toHaveLength(20)
		expect(first.nextCursor).toBe(20)
		expect(directions).toHaveBeenCalledTimes(20)
		const second = await admin.mapMeasure.travelTimes({
			operationId: operation.id,
			target,
			cursor: 20,
		})
		if (second.status !== 'target') throw new Error(second.status)
		expect(second.assets).toHaveLength(4)
		expect(second.nextCursor).toBeNull()
	})
})

describe('mapMeasure rights', () => {
	it('lets Admin, Éditeur, Membre and Acteur measure, not the Observateur', async () => {
		const { admin, org, operation } = await setUp()
		mockMatrix()
		const routeVia = vi
			.spyOn(routeViaProvider, 'routeVia')
			.mockResolvedValue({ status: 'not_found' })
		const points = [
			{ lat: 45, lon: 5 },
			{ lat: 45.1, lon: 5 },
		]
		const callers = [admin]
		for (const role of ['EDITOR', 'MEMBER', 'ACTEUR']) {
			callers.push(await addMember(operation.id, org.id, role))
		}
		for (const caller of callers) {
			expect((await caller.mapMeasure.travelTimes({ operationId: operation.id })).status).toBe(
				'matrix',
			)
			expect(
				await caller.mapMeasure.route({ operationId: operation.id, mode: 'foot', points }),
			).toEqual({ status: 'not_found' })
		}
		expect(routeVia).toHaveBeenCalledTimes(4)

		const observer = await addMember(operation.id, org.id, 'OBSERVER')
		await expect(
			observer.mapMeasure.travelTimes({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(
			observer.mapMeasure.route({ operationId: operation.id, mode: 'car', points }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).mapMeasure.travelTimes({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('refuses a closed Operation', async () => {
		const { admin, operation } = await setUp()
		await admin.operation.update({ id: operation.id, status: 'CLOSED' })
		await expect(admin.mapMeasure.travelTimes({ operationId: operation.id })).rejects.toMatchObject(
			{ code: 'BAD_REQUEST' },
		)
	})

	it('refuses a Moyen or a target from another Operation', async () => {
		const { ctx, org, admin, operation, walker } = await setUp()
		const other = await createOperationWithAssetAs(ctx, org.id)
		mockMatrix()
		await expect(
			admin.mapMeasure.travelTimes({
				operationId: operation.id,
				assetIds: [walker.id, other.asset.id],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		await expect(
			admin.mapMeasure.travelTimes({
				operationId: operation.id,
				target: { kind: 'asset', assetId: other.asset.id },
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})
})

describe('mapMeasure.route', () => {
	it('draws an itinerary through the points, on foot with the slope, avoiding the zones', async () => {
		const { ctx, admin, operation } = await setUp()
		await admin.zone.create({
			operationId: operation.id,
			name: 'Barrage',
			type: 'interdite',
			zoneTypeId: await defaultZoneTypeId(ctx, operation.id),
			geometry: square(5.2, 45.2),
		})
		const leg = (lat: number) => ({
			geometry: {
				type: 'LineString' as const,
				coordinates: [
					[5, lat],
					[5, lat + 0.1],
				] as [number, number][],
			},
			durationSeconds: 600,
			distanceMeters: 1000,
			ascentMeters: 40,
			steps: [],
		})
		const routeVia = vi
			.spyOn(routeViaProvider, 'routeVia')
			.mockResolvedValue({ status: 'ok', legs: [leg(45), leg(45.1)] })
		const points = [
			{ lat: 45, lon: 5 },
			{ lat: 45.1, lon: 5 },
			{ lat: 45.2, lon: 5 },
		]
		const result = await admin.mapMeasure.route({ operationId: operation.id, mode: 'foot', points })
		expect(routeVia).toHaveBeenCalledWith({
			profile: 'pedestrian',
			points,
			avoidPolygons: [square(5.2, 45.2)],
		})
		expect(result).toEqual({
			status: 'ok',
			legs: [leg(45), leg(45.1)].map(({ geometry, durationSeconds, distanceMeters }) => ({
				geometry,
				durationSeconds,
				distanceMeters,
			})),
		})
	})

	it('refuses one point or more than 25', async () => {
		const { admin, operation } = await setUp()
		const point = { lat: 45, lon: 5 }
		await expect(
			admin.mapMeasure.route({ operationId: operation.id, mode: 'car', points: [point] }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		await expect(
			admin.mapMeasure.route({
				operationId: operation.id,
				mode: 'car',
				points: Array.from({ length: 26 }, () => point),
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})
})
