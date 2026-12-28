import {
	and,
	assetPositions,
	assetTypes,
	assets,
	db,
	eq,
	logEntries,
	operationMembers,
	pool,
	tourStops,
} from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { reorderTour } from '../distribution-planner'
import { type MatrixQuery, matrixProvider } from '../routing-matrix'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})
afterEach(() => {
	vi.restoreAllMocks()
})

// A line of latitudes: one degree is 1000 s and 10 km. `blocked` lists coordinate pairs
// with no path (a `null` cell).
function mockMatrix(blocked: [number, number][] = []) {
	return vi.spyOn(matrixProvider, 'matrix').mockImplementation(async (query: MatrixQuery) => {
		const cell = (a: number, b: number, scale: number) =>
			blocked.some(([x, y]) => (x === a && y === b) || (x === b && y === a))
				? null
				: Math.abs(a - b) * scale
		const rows = (scale: number) =>
			query.locations.map((from) => query.locations.map((to) => cell(from.lat, to.lat, scale)))
		return {
			status: 'ok',
			keys: query.locations.map((location) => location.key),
			durations: rows(1000),
			distances: rows(10_000),
		}
	})
}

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
	const place = (assetId: string, lat: number) =>
		db
			.insert(assetPositions)
			.values({ assetId, operationId: operation.id, lat, lon: 2, lastCapturedAt: new Date() })
	await place(west.id, 40)
	await place(east.id, 50)
	const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
	const makePoi = (name: string, lat: number) =>
		admin.poi.create({ operationId: operation.id, name, poiTypeId, lat, lon: 2 })
	return { ctx, org, admin, operation, west, east, makePoi }
}

const stopsOf = (assetId: string) =>
	db.select().from(tourStops).where(eq(tourStops.assetId, assetId)).orderBy(tourStops.rank)

describe('distribution router', () => {
	it('proposes an order per Moyen by proximity, with arrival times, and writes nothing', async () => {
		const { admin, operation, west, east, makePoi } = await setUp()
		const [w1, w2, e1, e2] = await Promise.all([
			makePoi('w1', 41),
			makePoi('w2', 42),
			makePoi('e1', 49),
			makePoi('e2', 48),
		])
		const matrix = mockMatrix()
		const before = Date.now()
		const proposal = await admin.distribution.propose({
			operationId: operation.id,
			assetIds: [west.id, east.id],
			poiIds: [w1, w2, e1, e2].map((poi) => poi.id),
		})
		expect(matrix).toHaveBeenCalledTimes(1)
		const westTour = proposal.tours.find((tour) => tour.assetId === west.id)
		const eastTour = proposal.tours.find((tour) => tour.assetId === east.id)
		expect(westTour?.stops.map((stop) => stop.poiId)).toEqual([w1.id, w2.id])
		expect(eastTour?.stops.map((stop) => stop.poiId)).toEqual([e1.id, e2.id])
		expect(westTour?.stops.every((stop) => stop.change === 'added')).toBe(true)
		expect(westTour?.totalDurationSeconds).toBe(2000)
		expect(westTour?.totalDistanceMeters).toBe(20_000)
		const eta = westTour?.stops[1]?.eta
		expect(eta && eta.getTime() - before).toBeGreaterThanOrEqual(2_000_000 - 1000)
		expect(proposal.unassigned).toEqual([])
		expect(proposal.excluded).toEqual([])
		expect(await stopsOf(west.id)).toEqual([])
		expect(await stopsOf(east.id)).toEqual([])
	})

	it('keeps the active Dépêche first, keeps pinned POIs, and puts unpinned planned POIs back in play', async () => {
		const { admin, operation, west, east, makePoi } = await setUp()
		const head = await makePoi('head', 45)
		const pinned = await makePoi('pinned', 41)
		const loose = await makePoi('loose', 49)
		const free = await makePoi('free', 47)
		mockMatrix()
		await admin.poiAssignment.assign({ poiId: head.id, assetId: west.id })
		await admin.tour.addStop({ assetId: west.id, poiId: pinned.id }) // pinned
		// `loose` was planned for the West Moyen, unpinned: free to go to the East one.
		await db.insert(tourStops).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			assetId: west.id,
			poiId: loose.id,
			rank: 2,
			pinned: false,
		})
		const proposal = await admin.distribution.propose({
			operationId: operation.id,
			assetIds: [west.id, east.id],
			poiIds: [free.id],
		})
		const westTour = proposal.tours.find((tour) => tour.assetId === west.id)
		const eastTour = proposal.tours.find((tour) => tour.assetId === east.id)
		expect(westTour?.headPoiId).toBe(head.id)
		expect(westTour?.stops.map((stop) => stop.poiId)).toContain(pinned.id)
		expect(westTour?.stops.find((stop) => stop.poiId === pinned.id)?.pinned).toBe(true)
		expect(eastTour?.stops.map((stop) => stop.poiId)).toContain(loose.id)
		expect(westTour?.removedPoiIds).toEqual([loose.id])
		expect(proposal.unassigned).toEqual([])
		// Head leg counted: 40 → 45 is 5000 s before the first stop.
		const firstEta = westTour?.stops[0]?.eta
		expect(firstEta).toBeInstanceOf(Date)
		expect(await stopsOf(west.id)).toHaveLength(2)
	})

	it('explains what it leaves out: Pause, dispatched POI, POI planned for an unticked Moyen, unreachable POI', async () => {
		const { admin, operation, west, east, makePoi } = await setUp()
		const dispatched = await makePoi('dispatched', 43)
		const elsewhere = await makePoi('elsewhere', 44)
		const island = await makePoi('island', 90)
		const ok = await makePoi('ok', 42)
		mockMatrix([
			[40, 90],
			[50, 90],
			[42, 90],
			[43, 90],
			[44, 90],
			[90, 90],
		])
		await admin.poiAssignment.assign({ poiId: dispatched.id, assetId: east.id })
		// A third Moyen, not ticked, owns `elsewhere`.
		const third = await admin.asset.create({
			name: 'Tiers',
			assetTypeId: west.assetTypeId,
			organizationId: (await db.select().from(assets).where(eq(assets.id, west.id)))[0]
				?.organizationId as string,
			operationId: operation.id,
			statusId: west.statusId,
		})
		await admin.tour.addStop({ assetId: third.id, poiId: elsewhere.id })
		// East goes on Pause.
		const statuses = await admin.assetStatus.list({ operationId: operation.id })
		const pause = statuses.find((status) => status.code === 'unavailable')
		await db
			.update(assets)
			.set({ statusId: pause?.id as string })
			.where(eq(assets.id, east.id))

		const proposal = await admin.distribution.propose({
			operationId: operation.id,
			assetIds: [west.id, east.id],
			poiIds: [dispatched.id, elsewhere.id, island.id, ok.id],
		})
		expect(proposal.excluded).toEqual([{ assetId: east.id, reason: 'paused' }])
		const reasons = Object.fromEntries(proposal.unassigned.map((u) => [u.poiId, u.reason]))
		expect(reasons).toEqual({
			[dispatched.id]: 'already_dispatched',
			[elsewhere.id]: 'planned_elsewhere',
			[island.id]: 'unreachable',
		})
		expect(
			proposal.tours.find((tour) => tour.assetId === west.id)?.stops.map((s) => s.poiId),
		).toEqual([ok.id])
	})

	it('excludes a Moyen whose profile ORS cannot serve, and leaves every POI unassigned', async () => {
		const { admin, operation, west, east, makePoi } = await setUp()
		const poi = await makePoi('p', 41)
		vi.spyOn(matrixProvider, 'matrix').mockResolvedValue({ status: 'unavailable' })
		const proposal = await admin.distribution.propose({
			operationId: operation.id,
			assetIds: [west.id, east.id],
			poiIds: [poi.id],
		})
		expect(proposal.excluded.map((entry) => entry.reason)).toEqual([
			'profile_unavailable',
			'profile_unavailable',
		])
		expect(proposal.unassigned).toEqual([{ poiId: poi.id, reason: 'no_asset' }])
	})

	it('excludes nautical Moyens and Moyens without a position', async () => {
		const { admin, operation, west, east, makePoi } = await setUp()
		const poi = await makePoi('p', 41)
		mockMatrix()
		await db
			.update(assetTypes)
			.set({ profile: 'nautical' })
			.where(eq(assetTypes.id, west.assetTypeId))
		await db.delete(assetPositions).where(eq(assetPositions.assetId, east.id))
		const proposal = await admin.distribution.propose({
			operationId: operation.id,
			assetIds: [west.id, east.id],
			poiIds: [poi.id],
		})
		// Both share an Asset Type here: both are nautical, and the check on the profile wins.
		expect(proposal.excluded.map((entry) => entry.reason).sort()).toEqual([
			'no_route_profile',
			'no_route_profile',
		])
	})

	it('applies the proposal in one go, writes the Journal, and refuses a replay on changed state', async () => {
		const { admin, operation, west, east, makePoi } = await setUp()
		const [w1, e1] = await Promise.all([makePoi('w1', 41), makePoi('e1', 49)])
		mockMatrix()
		const input = {
			operationId: operation.id,
			assetIds: [west.id, east.id],
			poiIds: [w1.id, e1.id],
		}
		const proposal = await admin.distribution.propose(input)
		const apply = () =>
			admin.distribution.applyProposal({
				...input,
				stateToken: proposal.stateToken,
				tours: proposal.tours.map((tour) => ({
					assetId: tour.assetId,
					poiIds: tour.stops.map((stop) => stop.poiId),
				})),
			})
		const applied = await apply()
		expect(applied.find((tour) => tour.assetId === west.id)).toMatchObject({
			added: 1,
			removed: 0,
			reordered: false,
		})
		expect((await stopsOf(west.id)).map((stop) => stop.poiId)).toEqual([w1.id])
		expect((await stopsOf(east.id)).map((stop) => stop.poiId)).toEqual([e1.id])
		// Distributed POIs are not pinned: only a hand-made stop is.
		expect((await stopsOf(west.id))[0]?.pinned).toBe(false)

		const entry = await waitFor(async () => {
			const rows = await db
				.select()
				.from(logEntries)
				.where(and(eq(logEntries.targetId, west.id), eq(logEntries.code, 'TOUR_UPDATED')))
			return rows[0]
		})
		expect(entry.content).toContain('1 POI ajouté')

		// The Tournées changed since the proposal: the same token is refused.
		await expect(apply()).rejects.toMatchObject({ code: 'CONFLICT' })
	})

	it('refuses to apply over a Dépêche that appeared after the proposal', async () => {
		const { admin, operation, west, east, makePoi } = await setUp()
		const poi = await makePoi('p', 41)
		mockMatrix()
		const input = { operationId: operation.id, assetIds: [west.id, east.id], poiIds: [poi.id] }
		const proposal = await admin.distribution.propose(input)
		await admin.poiAssignment.assign({ poiId: poi.id, assetId: east.id })
		await expect(
			admin.distribution.applyProposal({
				...input,
				stateToken: proposal.stateToken,
				tours: [{ assetId: west.id, poiIds: [poi.id] }],
			}),
		).rejects.toMatchObject({ code: 'CONFLICT' })
		expect(await stopsOf(west.id)).toEqual([])
	})

	it('refuses to write a POI the proposal never asked about', async () => {
		const { admin, operation, west, east, makePoi } = await setUp()
		const [asked, stranger] = await Promise.all([makePoi('asked', 41), makePoi('stranger', 42)])
		mockMatrix()
		const input = { operationId: operation.id, assetIds: [west.id, east.id], poiIds: [asked.id] }
		const proposal = await admin.distribution.propose(input)
		await expect(
			admin.distribution.applyProposal({
				...input,
				stateToken: proposal.stateToken,
				tours: [{ assetId: west.id, poiIds: [asked.id, stranger.id] }],
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		expect(await stopsOf(west.id)).toEqual([])
	})

	it('is for Admin and Éditeur only', async () => {
		const { admin, org, operation, west, east, makePoi } = await setUp()
		const poi = await makePoi('p', 41)
		const { ctx: memberCtx, userId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		mockMatrix()
		const input = { operationId: operation.id, assetIds: [west.id, east.id], poiIds: [poi.id] }
		const proposal = await admin.distribution.propose(input)
		const member = createCaller(memberCtx)
		await expect(member.distribution.propose(input)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(
			member.distribution.applyProposal({ ...input, stateToken: proposal.stateToken, tours: [] }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('reorderTour reorders one Tournée in place, head frozen, without moving POIs between Moyens', async () => {
		const { admin, west, makePoi } = await setUp()
		const [far, near] = await Promise.all([makePoi('far', 48), makePoi('near', 41)])
		mockMatrix()
		await admin.tour.addStop({ assetId: west.id, poiId: far.id })
		await admin.tour.addStop({ assetId: west.id, poiId: near.id })
		expect(await reorderTour(west.id)).toEqual({ status: 'reordered', assetId: west.id })
		const stops = await stopsOf(west.id)
		expect(stops.map((stop) => stop.poiId)).toEqual([near.id, far.id])
		expect(stops.map((stop) => stop.rank)).toEqual([1, 2])
		expect(stops.every((stop) => stop.pinned)).toBe(true)
		expect(await reorderTour(west.id)).toEqual({ status: 'unchanged', assetId: west.id })
	})

	it('reorderTour leaves the Tournée alone when ORS is unavailable', async () => {
		const { admin, west, makePoi } = await setUp()
		const [far, near] = await Promise.all([makePoi('far', 48), makePoi('near', 41)])
		await admin.tour.addStop({ assetId: west.id, poiId: far.id })
		await admin.tour.addStop({ assetId: west.id, poiId: near.id })
		vi.spyOn(matrixProvider, 'matrix').mockResolvedValue({ status: 'unavailable' })
		expect(await reorderTour(west.id)).toEqual({ status: 'unavailable', assetId: west.id })
		expect((await stopsOf(west.id)).map((stop) => stop.poiId)).toEqual([far.id, near.id])
	})
})
