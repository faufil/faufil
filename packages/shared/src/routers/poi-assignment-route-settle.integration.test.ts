// A route never stays `computing`: an error settles it as `unavailable`, an
// abandoned row is recomputed on the next move, and a slow answer never replaces a newer
// one.
import { asc, db, desc, eq, poiAssignmentRoutes, pool } from '@faufil/db'
import type { RouteResult } from '@faufil/domain'
import { generateId } from '@faufil/domain'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import {
	recheckPoiAssignmentForDispatchedAssetDeviation,
	recheckPoiAssignmentsForMovedTarget,
} from '../poi-assignment-routing'
import { routingProvider } from '../routing'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
	waitForFinalRoute,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

afterEach(() => {
	vi.restoreAllMocks()
})

function okRoute(lon: number): RouteResult {
	return {
		status: 'ok',
		geometry: {
			type: 'LineString',
			coordinates: [
				[2.3, 48.8],
				[lon, 48.85],
			],
		},
		durationSeconds: 300,
		distanceMeters: 1000,
		steps: [],
	}
}

async function routesOf(poiAssignmentId: string) {
	return db
		.select()
		.from(poiAssignmentRoutes)
		.where(eq(poiAssignmentRoutes.poiAssignmentId, poiAssignmentId))
		.orderBy(asc(poiAssignmentRoutes.computedAt))
}

async function lastRouteOf(poiAssignmentId: string) {
	const [row] = await db
		.select()
		.from(poiAssignmentRoutes)
		.where(eq(poiAssignmentRoutes.poiAssignmentId, poiAssignmentId))
		.orderBy(desc(poiAssignmentRoutes.computedAt))
		.limit(1)
	return row
}

// A Moyen dispatched to another Moyen, both with a known position, the assign's own
// computation settled (as `unavailable`, so it can't be mistaken for a later result).
async function dispatchToTarget() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	const target = await caller.asset.create({
		name: 'Cible',
		assetTypeId: asset.assetTypeId,
		organizationId: org.id,
		operationId: operation.id,
		statusId: asset.statusId,
	})
	for (const [assetId, lat, lon] of [
		[asset.id, 48.8, 2.3],
		[target.id, 48.85, 2.35],
	] as const) {
		await caller.position.setManualPosition({ operationId: operation.id, assetId, lat, lon })
	}
	const spy = vi.spyOn(routingProvider, 'route').mockResolvedValue({ status: 'unavailable' })
	const dispatch = await caller.poiAssignment.assign({
		targetAssetId: target.id,
		assetId: asset.id,
	})
	await waitForFinalRoute(dispatch.id)
	spy.mockRestore()
	return { caller, dispatch, asset, target }
}

// What a restart in the middle of a computation leaves behind: the last row is a
// `computing` one, `ageMs` old. The rows before it are moved back further.
async function insertAbandonedComputingRow(poiAssignmentId: string, ageMs: number) {
	const [first] = await routesOf(poiAssignmentId)
	if (!first) throw new Error('no route yet')
	await db
		.update(poiAssignmentRoutes)
		.set({ computedAt: new Date(Date.now() - ageMs - 60_000) })
		.where(eq(poiAssignmentRoutes.poiAssignmentId, poiAssignmentId))
	await db.insert(poiAssignmentRoutes).values({
		id: generateId(),
		poiAssignmentId,
		status: 'computing',
		profile: first.profile,
		activeZoneIds: [],
		computedAt: new Date(Date.now() - ageMs),
	})
}

describe('a route never stays computing', () => {
	it('settles as unavailable when the routing call throws', async () => {
		const { caller, dispatch } = await dispatchToTarget()
		vi.spyOn(routingProvider, 'route').mockRejectedValue(new Error('boom'))

		await expect(caller.poiAssignment.recalculateRoute({ id: dispatch.id })).rejects.toThrow()

		expect((await lastRouteOf(dispatch.id))?.status).toBe('unavailable')
	})

	it('recomputes a computing row abandoned 2 minutes ago when the target moves', async () => {
		const { dispatch, target } = await dispatchToTarget()
		await insertAbandonedComputingRow(dispatch.id, 120_000)
		const spy = vi.spyOn(routingProvider, 'route').mockResolvedValue(okRoute(2.35))

		await recheckPoiAssignmentsForMovedTarget(target.id, { lat: 48.85, lon: 2.35 })

		expect(spy).toHaveBeenCalledTimes(1)
		expect((await lastRouteOf(dispatch.id))?.status).toBe('ok')
	})

	it('recomputes a computing row abandoned 2 minutes ago when the dispatched Moyen moves', async () => {
		const { dispatch, asset } = await dispatchToTarget()
		await insertAbandonedComputingRow(dispatch.id, 120_000)
		const spy = vi.spyOn(routingProvider, 'route').mockResolvedValue(okRoute(2.35))

		await recheckPoiAssignmentForDispatchedAssetDeviation(asset.id, { lat: 48.8, lon: 2.3 })

		expect(spy).toHaveBeenCalledTimes(1)
		expect((await lastRouteOf(dispatch.id))?.status).toBe('ok')
	})

	it('leaves a computing row still within its 60 s alone', async () => {
		const { dispatch, asset, target } = await dispatchToTarget()
		await insertAbandonedComputingRow(dispatch.id, 10_000)
		const spy = vi.spyOn(routingProvider, 'route').mockResolvedValue(okRoute(2.35))

		await recheckPoiAssignmentsForMovedTarget(target.id, { lat: 48.9, lon: 2.4 })
		await recheckPoiAssignmentForDispatchedAssetDeviation(asset.id, { lat: 48.8, lon: 2.3 })

		expect(spy).not.toHaveBeenCalled()
		expect((await lastRouteOf(dispatch.id))?.status).toBe('computing')
	})

	it('keeps the second of two requests when the first answers last', async () => {
		const { caller, dispatch } = await dispatchToTarget()
		let releaseFirst: (result: RouteResult) => void = () => {}
		const spy = vi
			.spyOn(routingProvider, 'route')
			.mockImplementationOnce(
				() =>
					new Promise((resolve) => {
						releaseFirst = resolve
					}),
			)
			.mockResolvedValueOnce(okRoute(2.36))

		const first = caller.poiAssignment.recalculateRoute({ id: dispatch.id })
		await waitFor(async () => (spy.mock.calls.length === 1 ? true : undefined))
		const second = await caller.poiAssignment.recalculateRoute({ id: dispatch.id })
		releaseFirst(okRoute(2.31))
		const firstRow = await first

		expect(second.status).toBe('ok')
		expect(firstRow.status).toBe('computing')
		const last = await lastRouteOf(dispatch.id)
		expect(last?.id).toBe(second.id)
		expect(last?.geometry?.coordinates.at(-1)).toEqual([2.36, 48.85])
		const finals = (await routesOf(dispatch.id)).filter((row) => row.status === 'ok')
		expect(finals.map((row) => row.id)).toEqual([second.id])
	})
})
