import { assetTypes, db, eq, pool, tourRoutes } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import type { RouteStep } from '@faufil/domain'

import { type RouteViaQuery, type RouteViaResult, routeViaProvider } from '../routing-via'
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

// A `tour_routes` row written before legs had a climb and steps.

const step: RouteStep = {
	type: 10,
	instruction: 'Arrive',
	name: null,
	distanceMeters: 0,
	wayPoints: [1, 1],
}

const routed = (query: RouteViaQuery): RouteViaResult => ({
	status: 'ok',
	legs: query.points.slice(1).map((to, index) => {
		const from = query.points[index] ?? to
		return {
			geometry: {
				type: 'LineString',
				coordinates: [
					[from.lon, from.lat],
					[to.lon, to.lat],
				],
			},
			durationSeconds: 100,
			distanceMeters: 1000,
			ascentMeters: 42,
			steps: [step],
		}
	}),
})

describe('itinéraires des Tournées stockés avant la montée et les consignes', () => {
	it('reads the old row, then computes it again with climb and steps', async () => {
		const ors = vi
			.spyOn(routeViaProvider, 'routeVia')
			.mockImplementation(async (query) => routed(query))
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const admin = createCaller(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		await db
			.update(assetTypes)
			.set({ profile: 'pedestrian' })
			.where(eq(assetTypes.id, asset.assetTypeId))
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
		const makePoi = (name: string, lat: number) =>
			admin.poi.create({ operationId: operation.id, name, poiTypeId, lat, lon: 2 })
		const head = await makePoi('h', 41)
		const planned = await makePoi('s1', 42)
		await admin.poiAssignment.assign({ poiId: head.id, assetId: asset.id })
		await admin.tour.addStop({ assetId: asset.id, poiId: planned.id })
		const legs = async () => {
			const tours = await admin.tour.list({ operationId: operation.id })
			return tours.find((tour) => tour.assetId === asset.id)?.legs ?? null
		}
		await legs()
		await vi.waitFor(async () => {
			if (!(await legs())) throw new Error('still computing')
		})

		// What the server stored before this ticket: no climb, no steps, older fingerprint.
		const oldLeg = {
			poiId: planned.id,
			status: 'ok',
			geometry: {
				type: 'LineString',
				coordinates: [
					[2, 41],
					[2, 42],
				],
			},
			durationSeconds: 100,
			distanceMeters: 1000,
		}
		await db
			.update(tourRoutes)
			.set({ fingerprint: 'before-2635', legs: [oldLeg] as never })
			.where(eq(tourRoutes.assetId, asset.id))
		ors.mockClear()

		const recomputed = await vi.waitFor(
			async () => {
				const current = await legs()
				if (!current) throw new Error('still computing')
				return current
			},
			{ timeout: 5000 },
		)
		expect(ors).toHaveBeenCalledTimes(1)
		expect(recomputed).toEqual([{ ...oldLeg, ascentMeters: 42, steps: [step] }])
	})
})
