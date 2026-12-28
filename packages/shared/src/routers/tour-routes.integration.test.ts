import {
	assetPositions,
	assetTypes,
	db,
	eq,
	instanceManagers,
	operationMembers,
	pool,
	tourRoutes,
} from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { type RouteViaQuery, type RouteViaResult, routeViaProvider } from '../routing-via'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	createParticipatingOrganizationAs,
	defaultAssetTypeId,
	defaultPoiTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { UNAVAILABLE_RETRY_MS } from '../tour-routes'

afterAll(async () => {
	await pool.end()
})
afterEach(() => {
	vi.restoreAllMocks()
})

// The planned legs' itineraries served by `tour.list`.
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
			durationSeconds: Math.abs(to.lat - from.lat) * 100,
			distanceMeters: Math.abs(to.lat - from.lat) * 1000,
			ascentMeters: null,
			steps: [],
		}
	}),
})

const mockOrs = (answer: (query: RouteViaQuery) => RouteViaResult = routed) =>
	vi.spyOn(routeViaProvider, 'routeVia').mockImplementation(async (query) => answer(query))

// Active Dépêche on the POI at latitude 41, then planned POIs at 42 and 43.
async function setUp() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const admin = createCaller(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	await db
		.update(assetTypes)
		.set({ profile: 'vehicle' })
		.where(eq(assetTypes.id, asset.assetTypeId))
	await db.insert(assetPositions).values({
		assetId: asset.id,
		operationId: operation.id,
		lat: 40,
		lon: 2,
		lastCapturedAt: new Date(),
	})
	const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
	const makePoi = (name: string, lat: number) =>
		admin.poi.create({ operationId: operation.id, name, poiTypeId, lat, lon: 2 })
	const h = await makePoi('h', 41)
	const s1 = await makePoi('s1', 42)
	const s2 = await makePoi('s2', 43)
	await admin.poiAssignment.assign({ poiId: h.id, assetId: asset.id })
	await admin.tour.addStop({ assetId: asset.id, poiId: s1.id })
	await admin.tour.addStop({ assetId: asset.id, poiId: s2.id })

	const tour = async () => {
		const tours = await admin.tour.list({ operationId: operation.id })
		const found = tours.find((candidate) => candidate.assetId === asset.id)
		if (!found) throw new Error('no tour')
		return found
	}
	// The first read starts the computation; poll until it is stored.
	const legs = () =>
		vi.waitFor(
			async () => {
				const { legs } = await tour()
				if (!legs) throw new Error('still computing')
				return legs
			},
			{ timeout: 5000 },
		)
	return { ctx, userId, org, admin, operation, asset, h, s1, s2, tour, legs, makePoi }
}

const latitudes = (query: RouteViaQuery | undefined) => query?.points.map((point) => point.lat)
describe('itinéraires des Tournées', () => {
	it('serves one leg per planned POI, computed in one call from the head destination', async () => {
		const ors = mockOrs()
		const { s1, s2, tour, legs } = await setUp()
		expect((await tour()).legs).toBeNull()
		const computed = await legs()
		expect(computed.map((leg) => [leg.poiId, leg.status, leg.durationSeconds])).toEqual([
			[s1.id, 'ok', 100],
			[s2.id, 'ok', 100],
		])
		expect(computed[0]?.distanceMeters).toBe(1000)
		expect(computed[0]?.geometry?.coordinates).toEqual([
			[2, 41],
			[2, 42],
		])
		expect(ors).toHaveBeenCalledTimes(1)
		expect(latitudes(ors.mock.calls[0]?.[0])).toEqual([41, 42, 43])
	})

	it('computes again when the Tournée changes, not when the Moyen moves', async () => {
		const ors = mockOrs()
		const { admin, asset, s2, legs, makePoi } = await setUp()
		await legs()

		await db.update(assetPositions).set({ lat: 45 }).where(eq(assetPositions.assetId, asset.id))
		await legs()
		expect(ors).toHaveBeenCalledTimes(1)

		const added = await makePoi('s3', 44)
		await admin.tour.addStop({ assetId: asset.id, poiId: added.id })
		expect(await legs()).toHaveLength(3)
		expect(ors).toHaveBeenCalledTimes(2)

		await admin.poi.update({ id: s2.id, lat: 46, lon: 2 })
		await vi.waitFor(async () => {
			const computed = await legs()
			expect(computed.some((leg) => leg.geometry?.coordinates.some(([, lat]) => lat === 46))).toBe(
				true,
			)
		})
	})

	it('marks only the impossible leg unreachable', async () => {
		mockOrs((query) =>
			query.points.some((point) => point.lat === 43) ? { status: 'not_found' } : routed(query),
		)
		const { s1, s2, legs } = await setUp()
		expect((await legs()).map((leg) => [leg.poiId, leg.status])).toEqual([
			[s1.id, 'ok'],
			[s2.id, 'unreachable'],
		])
	})

	it('says unavailable when ORS is down, and tries again later', async () => {
		let down = true
		mockOrs((query) => (down ? { status: 'unavailable' } : routed(query)))
		const { operation, legs } = await setUp()
		expect((await legs()).map((leg) => leg.status)).toEqual(['unavailable', 'unavailable'])

		down = false
		await db
			.update(tourRoutes)
			.set({ computedAt: new Date(Date.now() - UNAVAILABLE_RETRY_MS) })
			.where(eq(tourRoutes.operationId, operation.id))
		await vi.waitFor(async () => {
			expect((await legs()).map((leg) => leg.status)).toEqual(['ok', 'ok'])
		})
	})

	it('starts from the Moyen position once there is no active Dépêche', async () => {
		const ors = mockOrs()
		const { admin, operation, legs } = await setUp()
		await legs()
		const [active] = await admin.poiAssignment.listActive({ operationId: operation.id })
		if (!active) throw new Error('no dispatch')
		await admin.poiAssignment.unassign({ id: active.id })
		await legs()
		expect(latitudes(ors.mock.lastCall?.[0])).toEqual([40, 42, 43])
	})

	it('leaves from where the Moyen is after a Dépêche nobody watched', async () => {
		const ors = mockOrs()
		const { admin, operation, asset, h, legs } = await setUp()
		const endDispatch = async () => {
			const [active] = await admin.poiAssignment.listActive({ operationId: operation.id })
			if (!active) throw new Error('no dispatch')
			await admin.poiAssignment.unassign({ id: active.id })
		}
		await endDispatch()
		await legs()

		await db.update(assetPositions).set({ lat: 45 }).where(eq(assetPositions.assetId, asset.id))
		await admin.poiAssignment.assign({ poiId: h.id, assetId: asset.id })
		// The detour puts nothing back in the Tournée once cancelled: same stops, no head.
		await endDispatch()
		await legs()
		expect(latitudes(ors.mock.lastCall?.[0])?.[0]).toBe(45)
	})

	it('avoids a dangerous planned POI on every leg but the ones touching it', async () => {
		const ors = mockOrs()
		const { admin, s2, legs, makePoi } = await setUp()
		const s3 = await makePoi('s3', 44)
		const [tour] = await admin.tour.list({ operationId: s3.operationId })
		if (!tour) throw new Error('no tour')
		await admin.tour.addStop({ assetId: tour.assetId, poiId: s3.id })
		await admin.poi.update({ id: s2.id, dangerous: true })
		ors.mockClear()
		await vi.waitFor(async () => {
			await legs()
			const avoided = new Map(
				ors.mock.calls.map(([query]) => [latitudes(query)?.join('-'), query.avoidPolygons.length]),
			)
			expect(avoided.get('41-42')).toBe(1)
			expect(avoided.get('42-43')).toBe(0)
			expect(avoided.get('43-44')).toBe(0)
		})
	})

	it('gives a field account the geometry of its own Organization only', async () => {
		mockOrs()
		const { ctx, org, admin, operation, asset, legs, makePoi } = await setUp()
		await legs()
		const otherOrg = await createParticipatingOrganizationAs(ctx, operation.id)
		const otherAsset = await admin.asset.create({
			name: 'Autre organisation',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: otherOrg.id,
			operationId: operation.id,
			statusId: asset.statusId,
		})
		const s3 = await makePoi('s3', 44)
		await admin.tour.addStop({ assetId: otherAsset.id, poiId: s3.id })

		const { userId, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		const member = createCaller(memberCtx)
		const listAs = async (caller: typeof member) => {
			const tours = await caller.tour.list({ operationId: operation.id })
			return {
				own: tours.find((tour) => tour.assetId === asset.id),
				other: tours.find((tour) => tour.assetId === otherAsset.id),
			}
		}

		// Aboard no Moyen, the member has no Organization of their own to see.
		expect((await listAs(member)).own?.legs).toEqual([])

		await admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		await vi.waitFor(async () => {
			expect((await listAs(admin)).other?.legs).toHaveLength(1)
		})
		const seen = await listAs(member)
		expect(seen.own?.legs).toHaveLength(2)
		expect(seen.other?.stops).toHaveLength(1)
		expect(seen.other?.legs).toEqual([])
	})

	it('keeps no itinerary after the position history purge', async () => {
		mockOrs()
		const { userId, admin, operation, legs } = await setUp()
		await legs()
		await db.insert(instanceManagers).values({ userId })

		await admin.instanceAdmin.purgeAllPositionHistory()

		expect(
			await db.select().from(tourRoutes).where(eq(tourRoutes.operationId, operation.id)),
		).toEqual([])
	})
})
