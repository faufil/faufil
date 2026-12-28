import { assetPositions, assetTypes, db, eq, pool, tourStops } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { reorderTour } from '../distribution-planner'
import { type MatrixQuery, matrixProvider } from '../routing-matrix'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

// A Moyen outside the extent the ORS instance serves is excluded on its own, instead
// of ORS refusing the whole matrix of its profile. The extent is read once from
// `ORS_COVERAGE_EXTENT`; these tests set it here.
const coverage = vi.hoisted(() => ({
	extent: null as { west: number; south: number; east: number; north: number } | null,
}))
vi.mock('../routing', async (importOriginal) => ({
	...(await importOriginal<typeof import('../routing')>()),
	get orsCoverageExtent() {
		return coverage.extent
	},
}))

afterAll(async () => {
	await pool.end()
})
afterEach(() => {
	vi.restoreAllMocks()
	coverage.extent = null
})

// Travel time proportional to the difference in latitude.
function mockMatrix() {
	return vi.spyOn(matrixProvider, 'matrix').mockImplementation(async (query: MatrixQuery) => {
		const rows = (scale: number) =>
			query.locations.map((from) =>
				query.locations.map((to) => Math.abs(from.lat - to.lat) * scale),
			)
		return {
			status: 'ok',
			keys: query.locations.map((location) => location.key),
			durations: rows(1000),
			distances: rows(10_000),
		}
	})
}

// Two Moyens of the same profile: West at lat 40, East at lat 50.
async function setUp() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const admin = createCaller(ctx)
	const { operation, asset: west } = await createOperationWithAssetAs(ctx, org.id)
	const east = await admin.asset.create({
		name: 'Est',
		assetTypeId: west.assetTypeId,
		organizationId: org.id,
		operationId: operation.id,
		statusId: west.statusId,
	})
	await db.update(assetTypes).set({ profile: 'vehicle' }).where(eq(assetTypes.id, west.assetTypeId))
	for (const [assetId, lat] of [
		[west.id, 40],
		[east.id, 50],
	] as const) {
		await db
			.insert(assetPositions)
			.values({ assetId, operationId: operation.id, lat, lon: 2, lastCapturedAt: new Date() })
	}
	const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
	const makePoi = (name: string, lat: number) =>
		admin.poi.create({ operationId: operation.id, name, poiTypeId, lat, lon: 2 })
	return { admin, operation, west, east, makePoi }
}

describe('Moyen outside the routing extent', () => {
	it('is excluded alone with its own reason, the other Moyen of its profile gets the POIs', async () => {
		const { admin, operation, west, east, makePoi } = await setUp()
		const [p1, p2] = await Promise.all([makePoi('p1', 41), makePoi('p2', 42)])
		const matrix = mockMatrix()
		coverage.extent = { west: 0, south: 35, east: 5, north: 45 }
		const proposal = await admin.distribution.propose({
			operationId: operation.id,
			assetIds: [west.id, east.id],
			poiIds: [p1.id, p2.id],
		})
		expect(proposal.excluded).toEqual([{ assetId: east.id, reason: 'outside_coverage' }])
		expect(
			proposal.tours.find((tour) => tour.assetId === west.id)?.stops.map((stop) => stop.poiId),
		).toEqual([p1.id, p2.id])
		expect(proposal.unassigned).toEqual([])
		// Its position never reaches ORS.
		const sent = matrix.mock.calls.flatMap(([query]) => query.locations.map((l) => l.key))
		expect(sent).not.toContain(`asset:${east.id}`)
	})

	it('is never claimed without a declared extent', async () => {
		const { admin, operation, west, east, makePoi } = await setUp()
		const poi = await makePoi('p', 41)
		mockMatrix()
		const proposal = await admin.distribution.propose({
			operationId: operation.id,
			assetIds: [west.id, east.id],
			poiIds: [poi.id],
		})
		expect(proposal.excluded).toEqual([])
	})

	it('keeps its Tournée as it is on reorderTour', async () => {
		const { admin, west, makePoi } = await setUp()
		const [far, near] = await Promise.all([makePoi('far', 48), makePoi('near', 41)])
		await admin.tour.addStop({ assetId: west.id, poiId: far.id })
		await admin.tour.addStop({ assetId: west.id, poiId: near.id })
		const matrix = mockMatrix()
		// West sits at lat 40, south of this extent.
		coverage.extent = { west: 0, south: 45, east: 5, north: 55 }
		expect(await reorderTour(west.id)).toEqual({ status: 'unavailable', assetId: west.id })
		expect(matrix).not.toHaveBeenCalled()
		const stops = await db
			.select()
			.from(tourStops)
			.where(eq(tourStops.assetId, west.id))
			.orderBy(tourStops.rank)
		expect(stops.map((stop) => stop.poiId)).toEqual([far.id, near.id])
	})
})
