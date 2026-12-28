import { assetPositions, db, eq, operations, pool } from '@faufil/db'
import type { MapMeasureAccessAreasResult, ZoneGeometry } from '@faufil/domain'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
	accessAreaIsochroneProvider,
	clearAccessAreaCache,
	unionOfAreas,
} from '../map-measure-access-areas'
import type { IsochroneQuery, IsochroneResult } from '../reachable-area'
import { addMeasureMember, setUpMeasureFixture, square } from '../testing/map-measure-fixture'
import {
	createCaller,
	defaultPoiTypeId,
	defaultZoneTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})
beforeEach(() => {
	clearAccessAreaCache()
})
afterEach(() => {
	vi.restoreAllMocks()
})

async function setUp() {
	const fixture = await setUpMeasureFixture()
	return { ...fixture, admin: createCaller(fixture.ctx) }
}

// A square around the start, 0.001° wide per minute.
function areaAround(query: IsochroneQuery): ZoneGeometry {
	const half = query.minutes / 2000
	const { lat, lon } = query.from
	return {
		type: 'Polygon',
		coordinates: [
			[
				[lon - half, lat - half],
				[lon + half, lat - half],
				[lon + half, lat + half],
				[lon - half, lat + half],
				[lon - half, lat - half],
			],
		],
	}
}

function mockIsochrone(answer?: (query: IsochroneQuery) => IsochroneResult | null) {
	return vi
		.spyOn(accessAreaIsochroneProvider, 'isochrone')
		.mockImplementation(
			async (query) => answer?.(query) ?? { status: 'ok', polygon: areaAround(query) },
		)
}

const statuses = (result: MapMeasureAccessAreasResult) =>
	result.assets.map((asset) =>
		asset.status === 'ok' ? asset.areas.map((area) => area.status) : asset.status,
	)

describe('mapMeasure.accessAreas', () => {
	it('gives each Moyen one zone per duration, and the zones of each duration joined', async () => {
		const { admin, operation, walker, car1, drone, unplaced } = await setUp()
		const isochrone = mockIsochrone()
		const result = await admin.mapMeasure.accessAreas({
			operationId: operation.id,
			assetIds: [walker.id, car1.id, drone.id, unplaced.id],
			minutes: [5, 30],
		})

		// The Moyen without a position is left out; a drone has no zone.
		expect(result.assets.map((asset) => asset.assetId)).toEqual([walker.id, car1.id, drone.id])
		expect(statuses(result)).toEqual([['ok', 'ok'], ['ok', 'ok'], 'no_profile'])
		const [walkerAreas] = result.assets
		if (walkerAreas?.status !== 'ok') throw new Error('no zone')
		expect(walkerAreas.areas[0]).toMatchObject({ minutes: 5, avoidIgnored: false })
		expect(walkerAreas.areas[0]?.status === 'ok' && walkerAreas.areas[0].positionAt).toBeInstanceOf(
			Date,
		)

		// One ORS call per Moyen and per duration, each with its own profile.
		expect(isochrone).toHaveBeenCalledTimes(4)
		const asked = isochrone.mock.calls.map(([query]) => `${query.orsProfile} ${query.minutes}`)
		expect(asked.sort()).toEqual([
			'driving-car 30',
			'driving-car 5',
			'foot-walking 30',
			'foot-walking 5',
		])

		// 5 min: two small squares 2 km apart. 30 min: two squares of 3 km that overlap.
		expect(
			result.unions.map((union) => [union.minutes, union.geometry?.type, union.complete]),
		).toEqual([
			[5, 'MultiPolygon', true],
			[30, 'Polygon', true],
		])
	})

	it('sends the interdite Zones and the dangerous POIs to ORS', async () => {
		const { ctx, admin, operation, walker } = await setUp()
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
		const isochrone = mockIsochrone()
		await admin.mapMeasure.accessAreas({
			operationId: operation.id,
			assetIds: [walker.id],
			minutes: [15],
		})
		const [[query] = []] = isochrone.mock.calls
		expect(query?.avoidPolygons).toHaveLength(2)
		expect(query?.avoidPolygons?.[0]).toEqual(square(5.2, 45.2))
	})

	it('builds the zone without the zones to avoid when ORS cannot with them, and says so', async () => {
		const { ctx, admin, operation, walker } = await setUp()
		await admin.zone.create({
			operationId: operation.id,
			name: 'Barrage',
			type: 'interdite',
			zoneTypeId: await defaultZoneTypeId(ctx, operation.id),
			geometry: square(5.2, 45.2),
		})
		mockIsochrone((query) =>
			query.avoidPolygons?.length ? { status: 'unavailable', cannotBuild: true } : null,
		)
		const result = await admin.mapMeasure.accessAreas({
			operationId: operation.id,
			assetIds: [walker.id],
			minutes: [10],
		})
		const [walkerAreas] = result.assets
		expect(walkerAreas?.status === 'ok' && walkerAreas.areas[0]).toMatchObject({
			status: 'ok',
			avoidIgnored: true,
		})
	})

	it('answers unavailable zones, not an error, when ORS is stopped', async () => {
		const { admin, operation, walker, car1 } = await setUp()
		mockIsochrone(() => ({ status: 'unavailable' }))
		const result = await admin.mapMeasure.accessAreas({
			operationId: operation.id,
			assetIds: [walker.id, car1.id],
			minutes: [10],
		})
		expect(statuses(result)).toEqual([['unavailable'], ['unavailable']])
		expect(result.unions).toEqual([{ minutes: 10, geometry: null, complete: true }])
	})

	it('gives the other zones when one Moyen out of three fails', async () => {
		const { admin, operation, walker, car1, car2 } = await setUp()
		mockIsochrone((query) => (query.from.lat === 45.02 ? { status: 'unavailable' } : null))
		const result = await admin.mapMeasure.accessAreas({
			operationId: operation.id,
			assetIds: [walker.id, car1.id, car2.id],
			minutes: [10],
		})
		expect(statuses(result)).toEqual([['ok'], ['unavailable'], ['ok']])
		expect(result.unions[0]?.geometry?.type).toBe('MultiPolygon')
		expect(result.unions[0]?.geometry?.coordinates).toHaveLength(2)
	})

	it('makes no call for a Moyen moved 50 m, from another workstation too', async () => {
		const { admin, org, operation, walker } = await setUp()
		const isochrone = mockIsochrone()
		const input = { operationId: operation.id, assetIds: [walker.id], minutes: [10 as const] }
		await admin.mapMeasure.accessAreas(input)
		await db
			.update(assetPositions)
			.set({ lat: 45.00045, lastCapturedAt: new Date() })
			.where(eq(assetPositions.assetId, walker.id))
		const editor = createCaller(await addMeasureMember(operation.id, org.id, 'EDITOR'))
		const result = await editor.mapMeasure.accessAreas(input)
		expect(statuses(result)).toEqual([['ok']])
		expect(isochrone).toHaveBeenCalledTimes(1)
	})

	it('refuses more than 30 Moyens, more than 3 durations, or another duration', async () => {
		const { admin, operation, walker } = await setUp()
		const ids = Array.from({ length: 31 }, () => crypto.randomUUID())
		for (const input of [
			{ assetIds: ids, minutes: [5] },
			{ assetIds: [walker.id], minutes: [5, 10, 15, 30] },
			{ assetIds: [walker.id], minutes: [20] },
			{ assetIds: [walker.id], minutes: [5, 5] },
		]) {
			await expect(
				// @ts-expect-error a duration the schema refuses
				admin.mapMeasure.accessAreas({ operationId: operation.id, ...input }),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		}
	})
})

describe('mapMeasure.accessAreas rights', () => {
	it('lets Admin, Éditeur, Membre and Acteur measure, not the Observateur', async () => {
		const { admin, org, operation, walker } = await setUp()
		mockIsochrone()
		const input = { operationId: operation.id, assetIds: [walker.id], minutes: [5 as const] }
		const callers = [admin]
		for (const role of ['EDITOR', 'MEMBER', 'ACTEUR']) {
			callers.push(createCaller(await addMeasureMember(operation.id, org.id, role)))
		}
		for (const caller of callers) {
			expect(statuses(await caller.mapMeasure.accessAreas(input))).toEqual([['ok']])
		}
		const observer = createCaller(await addMeasureMember(operation.id, org.id, 'OBSERVER'))
		await expect(observer.mapMeasure.accessAreas(input)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(createCaller(strangerCtx).mapMeasure.accessAreas(input)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})

	it('refuses a closed Operation and a Moyen from another one', async () => {
		const { ctx, admin, operation, walker } = await setUp()
		const other = await setUpMeasureFixture()
		mockIsochrone()
		await expect(
			admin.mapMeasure.accessAreas({
				operationId: operation.id,
				assetIds: [walker.id, other.walker.id],
				minutes: [5],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		await admin.operation.update({ id: operation.id, status: 'CLOSED' })
		await expect(
			createCaller(ctx).mapMeasure.accessAreas({
				operationId: operation.id,
				assetIds: [walker.id],
				minutes: [5],
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})
})

// Squares in degrees, far from any real place: only the shape matters.
const box = (west: number, south: number, east: number, north: number): [number, number][] => [
	[west, south],
	[east, south],
	[east, north],
	[west, north],
	[west, south],
]

describe('unionOfAreas (PostGIS)', () => {
	it('joins two zones that overlap into one polygon', async () => {
		const union = await unionOfAreas([
			{ type: 'Polygon', coordinates: [box(0, 0, 2, 2)] },
			{ type: 'Polygon', coordinates: [box(1, 1, 3, 3)] },
		])
		expect(union?.type).toBe('Polygon')
		// The outline of the two squares: 8 corners, the first repeated.
		expect(union?.type === 'Polygon' && union.coordinates[0]).toHaveLength(9)
	})

	it('keeps two zones apart as two polygons', async () => {
		const union = await unionOfAreas([
			{ type: 'Polygon', coordinates: [box(0, 0, 1, 1)] },
			{ type: 'Polygon', coordinates: [box(5, 5, 6, 6)] },
		])
		expect(union?.type).toBe('MultiPolygon')
		expect(union?.coordinates).toHaveLength(2)
	})

	it('keeps the hole of a zone that no other zone covers', async () => {
		const ring = { type: 'Polygon' as const, coordinates: [box(0, 0, 4, 4), box(1, 1, 3, 3)] }
		const union = await unionOfAreas([
			ring,
			{ type: 'Polygon', coordinates: [box(3.5, 3.5, 6, 6)] },
		])
		expect(union?.type).toBe('Polygon')
		// The outline, and the hole still there.
		expect(union?.type === 'Polygon' && union.coordinates).toHaveLength(2)
	})

	it('gives a single zone back as it is, and nothing for none', async () => {
		const only: ZoneGeometry = { type: 'Polygon', coordinates: [box(0, 0, 1, 1)] }
		expect(await unionOfAreas([only])).toEqual(only)
		expect(await unionOfAreas([])).toBeNull()
	})
})
