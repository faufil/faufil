import { assetPositions, assetTypes, db, eq, pool } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { type MatrixQuery, OrsMatrixProvider, matrixProvider } from '../routing-matrix'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})
afterEach(() => {
	vi.restoreAllMocks()
})

// The real ORS client in front of a fake ORS: a line of latitudes (one degree is
// 1000 s and 10 km), and a `null` cell between two points at the same coordinates, which is
// what ORS answered in production when a Moyen stood on the only POI.
function fakeOrs() {
	const ors = new OrsMatrixProvider('http://ors.test', async (_url, init) => {
		const { locations, sources, destinations } = JSON.parse(String(init?.body)) as {
			locations: [number, number][]
			sources: number[]
			destinations: number[]
		}
		const rows = (scale: number) =>
			sources.map((s) =>
				destinations.map((d) => {
					const [from, to] = [locations[s], locations[d]]
					if (!from || !to || (from[0] === to[0] && from[1] === to[1])) return null
					return Math.abs(from[1] - to[1]) * scale
				}),
			)
		return Response.json({ durations: rows(1000), distances: rows(10_000) })
	})
	return vi
		.spyOn(matrixProvider, 'matrix')
		.mockImplementation((query: MatrixQuery) => ors.matrix(query))
}

async function setUp() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const admin = createCaller(ctx)
	const { operation, asset: onSite } = await createOperationWithAssetAs(ctx, org.id)
	const away = await admin.asset.create({
		name: 'Loin',
		assetTypeId: onSite.assetTypeId,
		organizationId: org.id,
		operationId: operation.id,
		statusId: onSite.statusId,
	})
	await db
		.update(assetTypes)
		.set({ profile: 'vehicle' })
		.where(eq(assetTypes.id, onSite.assetTypeId))
	const place = (assetId: string, lat: number) =>
		db
			.insert(assetPositions)
			.values({ assetId, operationId: operation.id, lat, lon: 2, lastCapturedAt: new Date() })
	await place(onSite.id, 40)
	await place(away.id, 40.075)
	const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
	const poi = await admin.poi.create({
		operationId: operation.id,
		name: 'Sur place',
		poiTypeId,
		lat: 40,
		lon: 2,
	})
	return { admin, operation, onSite, away, poi }
}

describe('a Moyen already on the POI', () => {
	it('gets the POI in a Répartition, with an immediate arrival', async () => {
		const { admin, operation, onSite, away, poi } = await setUp()
		fakeOrs()
		const before = Date.now()
		const proposal = await admin.distribution.propose({
			operationId: operation.id,
			assetIds: [onSite.id, away.id],
			poiIds: [poi.id],
		})
		const tour = proposal.tours.find((candidate) => candidate.assetId === onSite.id)
		expect(tour?.stops.map((stop) => stop.poiId)).toEqual([poi.id])
		expect(tour?.totalDurationSeconds).toBe(0)
		expect(tour?.stops[0]?.eta?.getTime()).toBeGreaterThanOrEqual(before - 1000)
		expect(proposal.tours.find((candidate) => candidate.assetId === away.id)?.stops ?? []).toEqual(
			[],
		)
		expect(proposal.unassigned).toEqual([])
	})

	it('has an arrival time in distribution.evaluateOrder', async () => {
		const { admin, operation, onSite, poi } = await setUp()
		fakeOrs()
		const evaluated = await admin.distribution.evaluateOrder({
			operationId: operation.id,
			assetId: onSite.id,
			poiIds: [poi.id],
		})
		if (evaluated.status !== 'ok') throw new Error(evaluated.status)
		expect(evaluated.stops[0]?.eta).toBeInstanceOf(Date)
		expect(evaluated.totalDurationSeconds).toBe(0)
		expect(evaluated.totalDistanceMeters).toBe(0)
	})
})
