import { db, desc, eq, poiAssignmentRoutes, pool, zones } from '@faufil/db'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { loadAvoidPolygons } from './distribution-planner'
import { routingProvider } from './routing'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	defaultZoneTypeId,
	signUpAndAuthenticate,
	waitFor,
	waitForTerminalRoute,
} from './testing/router-harness'

// One rule for "a Zone that blocks a route" (zone-obstacle.ts), and the recomputes
// that follow when a Zone becomes one through an edit or a restored Lot d'import.

afterAll(async () => {
	await pool.end()
})

// A fixed diagonal route [2.30,48.80]→[2.35,48.85]: `crossing` sits on its midpoint,
// `far` is well away from it.
const ROUTE = {
	type: 'LineString' as const,
	coordinates: [
		[2.3, 48.8],
		[2.35, 48.85],
	] as [number, number][],
}
function square(lon: number, lat: number) {
	return {
		type: 'Polygon' as const,
		coordinates: [
			[
				[lon, lat],
				[lon + 0.01, lat],
				[lon + 0.01, lat + 0.01],
				[lon, lat + 0.01],
				[lon, lat],
			] as [number, number][],
		],
	}
}
const crossing = square(2.32, 48.82)
const far = square(2.4, 48.9)

let routeSpy: { mockRestore: () => void }
beforeEach(() => {
	routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValue({
		status: 'ok',
		geometry: ROUTE,
		durationSeconds: 300,
		distanceMeters: 900,
		steps: [],
	})
})
afterEach(() => {
	routeSpy.mockRestore()
})

async function setUp() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	const zoneTypeId = await defaultZoneTypeId(ctx, operation.id)
	return { ctx, operation, asset, caller, zoneTypeId }
}

async function dispatchAlongRoute(fixture: Awaited<ReturnType<typeof setUp>>) {
	const { ctx, operation, asset, caller } = fixture
	const poi = await caller.poi.create({
		operationId: operation.id,
		name: 'Destination',
		poiTypeId: await defaultPoiTypeId(ctx, operation.id),
		lat: 48.85,
		lon: 2.35,
	})
	await caller.position.setManualPosition({
		operationId: operation.id,
		assetId: asset.id,
		lat: 48.8,
		lon: 2.3,
	})
	const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
	await waitForTerminalRoute(dispatch.id)
	return dispatch
}

function routesOf(poiAssignmentId: string) {
	return db
		.select()
		.from(poiAssignmentRoutes)
		.where(eq(poiAssignmentRoutes.poiAssignmentId, poiAssignmentId))
		.orderBy(desc(poiAssignmentRoutes.computedAt))
}

// The newest settled route once more rows than `before` exist.
function waitForRecompute(poiAssignmentId: string, before: number) {
	return waitFor(async () => {
		const rows = await routesOf(poiAssignmentId)
		const latest = rows[0]
		return rows.length > before && latest && latest.status !== 'computing' ? latest : undefined
	})
}

// A recompute is fire-and-forget: give one the time to start before saying none did.
async function expectNoRecompute(poiAssignmentId: string, before: number) {
	await new Promise((resolve) => setTimeout(resolve, 500))
	expect((await routesOf(poiAssignmentId)).length).toBe(before)
}

describe('Zone qui fait obstacle', () => {
	it('turning an information Zone interdite reroutes the dispatch it crosses, with no other gesture', async () => {
		const fixture = await setUp()
		const { operation, caller, zoneTypeId } = fixture
		const zone = await caller.zone.create({
			operationId: operation.id,
			name: 'Secteur',
			type: 'information',
			zoneTypeId,
			geometry: crossing,
		})
		const dispatch = await dispatchAlongRoute(fixture)
		const before = (await routesOf(dispatch.id)).length

		await caller.zone.update({ id: zone.id, type: 'interdite' })

		const latest = await waitForRecompute(dispatch.id, before)
		expect(latest.activeZoneIds).toEqual([zone.id])
	})

	it('reshaping an interdite Zone onto the route reroutes it', async () => {
		const fixture = await setUp()
		const { operation, caller, zoneTypeId } = fixture
		const zone = await caller.zone.create({
			operationId: operation.id,
			name: 'Barrage',
			type: 'interdite',
			zoneTypeId,
			geometry: far,
		})
		const dispatch = await dispatchAlongRoute(fixture)
		const before = (await routesOf(dispatch.id)).length

		await caller.zone.update({ id: zone.id, geometry: crossing })

		await waitForRecompute(dispatch.id, before)
	})

	it('renaming an interdite Zone across the route recomputes nothing', async () => {
		const fixture = await setUp()
		const { operation, caller, zoneTypeId } = fixture
		const dispatch = await dispatchAlongRoute(fixture)
		const initial = (await routesOf(dispatch.id)).length
		const zone = await caller.zone.create({
			operationId: operation.id,
			name: 'Barrage',
			type: 'interdite',
			zoneTypeId,
			geometry: crossing,
		})
		// zone.create itself reroutes: let that one land first.
		await waitForRecompute(dispatch.id, initial)
		const before = (await routesOf(dispatch.id)).length

		await caller.zone.update({ id: zone.id, name: 'Barrage nord', geometry: crossing })

		await expectNoRecompute(dispatch.id, before)
	})

	it('an archived Zone, or one of an archived Lot, blocks neither the itinerary nor the Répartition', async () => {
		const fixture = await setUp()
		const { operation, caller, zoneTypeId } = fixture
		await caller.zoneType.update({ id: zoneTypeId, defaultKind: 'interdite' })
		const batch = await caller.importBatch.create({
			operationId: operation.id,
			name: 'Fermetures',
			sourceFilename: 'fermetures.geojson',
			format: 'geojson',
			pois: [],
			zoneTypeId,
			zones: [{ name: 'Route fermée', geometry: crossing }],
		})
		const archivedZone = await caller.zone.create({
			operationId: operation.id,
			name: 'Ancienne fermeture',
			type: 'interdite',
			zoneTypeId,
			geometry: crossing,
		})
		await db.update(zones).set({ archivedAt: new Date() }).where(eq(zones.id, archivedZone.id))
		await caller.importBatch.archive({ id: batch.id })

		const dispatch = await dispatchAlongRoute(fixture)
		const [route] = await routesOf(dispatch.id)
		expect(route?.activeZoneIds).toEqual([])
		expect(await loadAvoidPolygons(operation.id, new Set())).toEqual([])
	})

	it('restoring a Lot whose Zone crosses the route reroutes it', async () => {
		const fixture = await setUp()
		const { operation, caller, zoneTypeId } = fixture
		await caller.zoneType.update({ id: zoneTypeId, defaultKind: 'interdite' })
		const batch = await caller.importBatch.create({
			operationId: operation.id,
			name: 'Fermetures',
			sourceFilename: 'fermetures.geojson',
			format: 'geojson',
			pois: [],
			zoneTypeId,
			zones: [{ name: 'Route fermée', geometry: crossing }],
		})
		await caller.importBatch.archive({ id: batch.id })
		const dispatch = await dispatchAlongRoute(fixture)
		const before = (await routesOf(dispatch.id)).length

		await caller.importBatch.unarchive({ id: batch.id })

		const latest = await waitForRecompute(dispatch.id, before)
		expect(latest.activeZoneIds).toHaveLength(1)
	})
})
