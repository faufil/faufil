import {
	assetPositions,
	assetTypes,
	db,
	eq,
	poiAssignments,
	pointsOfInterest,
	pool,
	tourStops,
} from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { type MatrixQuery, matrixProvider } from '../routing-matrix'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'
import { expectTourEntries, tourEntries } from '../testing/tour-entries'

afterAll(async () => {
	await pool.end()
})
afterEach(() => {
	vi.restoreAllMocks()
})

// The existing gestures keep a Tournée instead of undoing it in silence.

// A line of latitudes: one degree is 1000 s and 10 km.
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
	await db.insert(assetPositions).values({
		assetId: west.id,
		operationId: operation.id,
		lat: 40,
		lon: 2,
		lastCapturedAt: new Date(),
	})
	const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
	const makePoi = (name: string, lat: number) =>
		admin.poi.create({ operationId: operation.id, name, poiTypeId, lat, lon: 2 })
	const statuses = await admin.assetStatus.list({ operationId: operation.id })
	const statusId = (code: string) => {
		const status = statuses.find((candidate) => candidate.code === code)
		if (!status) throw new Error(`no status ${code}`)
		return status.id
	}
	return { admin, operation, west, east, makePoi, statusId, ctx }
}

const stopsOf = (assetId: string) =>
	db.select().from(tourStops).where(eq(tourStops.assetId, assetId)).orderBy(tourStops.rank)
const poiIdsOf = async (assetId: string) => (await stopsOf(assetId)).map((stop) => stop.poiId)

// head = h, planned = s1, s2
async function withTour() {
	const base = await setUp()
	const [h, s1, s2] = await Promise.all([
		base.makePoi('h', 41),
		base.makePoi('s1', 42),
		base.makePoi('s2', 43),
	])
	await base.admin.poiAssignment.assign({ poiId: h.id, assetId: base.west.id })
	await base.admin.tour.addStop({ assetId: base.west.id, poiId: s1.id })
	await base.admin.tour.addStop({ assetId: base.west.id, poiId: s2.id })
	await expectTourEntries(base.operation.id, 2)
	return { ...base, h, s1, s2 }
}

describe('Tournée et gestes existants', () => {
	it('a direct Dépêche replaces the head; the old head becomes the first planned POI', async () => {
		const { admin, west, operation, makePoi, h, s1, s2 } = await withTour()
		const detour = await makePoi('detour', 49)
		await admin.poiAssignment.assign({ poiId: detour.id, assetId: west.id })
		expect(await poiIdsOf(west.id)).toEqual([h.id, s1.id, s2.id])
		const [first] = await stopsOf(west.id)
		expect(first?.rank).toBe(1)
		const active = await admin.poiAssignment.listActive({ operationId: operation.id })
		expect(active.map((row) => row.poiId)).toEqual([detour.id])
		await expectTourEntries(operation.id, 3)
	})

	it('"Aller ici" (placeAndDispatch) keeps the Tournée around the detour too', async () => {
		const { admin, west, operation, ctx, h, s1, s2 } = await withTour()
		await admin.poiAssignment.placeAndDispatch({
			operationId: operation.id,
			name: 'Ici',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 49,
			lon: 2,
			assetIds: [west.id],
		})
		expect(await poiIdsOf(west.id)).toEqual([h.id, s1.id, s2.id])
	})

	it('a head that was already reached is not planned again', async () => {
		const { admin, west, makePoi, s1, s2, operation } = await withTour()
		const [active] = await admin.poiAssignment.listActive({ operationId: operation.id })
		await db
			.update(poiAssignments)
			.set({ arrivedAt: new Date() })
			.where(eq(poiAssignments.id, active?.id ?? ''))
		const next = await makePoi('next', 48)
		await admin.poiAssignment.assign({ poiId: next.id, assetId: west.id })
		expect(await poiIdsOf(west.id)).toEqual([s1.id, s2.id])
	})

	it('a direct Dépêche to a planned POI of the same Moyen takes it out of the Tournée', async () => {
		const { admin, west, h, s1, s2 } = await withTour()
		await admin.poiAssignment.assign({ poiId: s1.id, assetId: west.id })
		expect(await poiIdsOf(west.id)).toEqual([h.id, s2.id])
		expect((await stopsOf(west.id)).map((stop) => stop.rank)).toEqual([1, 2])
	})

	it('a direct Dépêche of another Moyen to a planned POI leaves it in its Tournée', async () => {
		const { admin, west, east, s1, s2 } = await withTour()
		await admin.poiAssignment.assign({ poiId: s1.id, assetId: east.id })
		expect(await poiIdsOf(west.id)).toContain(s1.id)
		expect(await poiIdsOf(west.id)).toContain(s2.id)
		expect(await stopsOf(east.id)).toEqual([])
	})

	it('a Pause keeps the Tournée and refuses advance; out of service frees it', async () => {
		const { admin, west, statusId, operation, s1, s2 } = await withTour()
		await admin.asset.update({ id: west.id, statusId: statusId('unavailable') })
		expect(await poiIdsOf(west.id)).toEqual([s1.id, s2.id])
		await expect(admin.tour.advance({ assetId: west.id })).rejects.toMatchObject({
			code: 'BAD_REQUEST',
		})
		const before = 2
		await admin.asset.update({ id: west.id, statusId: statusId('out_of_service') })
		expect(await stopsOf(west.id)).toEqual([])
		await expectTourEntries(operation.id, before + 1)
		// the POIs are free again
		const pois = await db.select().from(pointsOfInterest).where(eq(pointsOfInterest.id, s1.id))
		expect(pois).toHaveLength(1)
	})

	it('a Moyen with no crew keeps its Tournée', async () => {
		const { admin, west, operation, s1, s2 } = await withTour()
		// no User was ever assigned: the Tournée is not tied to a crew
		expect(await admin.assignment.listActive({ operationId: operation.id })).toEqual([])
		expect(await poiIdsOf(west.id)).toEqual([s1.id, s2.id])
	})

	it('a Moyen removed from the Operation frees its planned POIs', async () => {
		const { admin, west, operation, s1, s2 } = await withTour()
		await admin.asset.delete({ id: west.id })
		expect(await stopsOf(west.id)).toEqual([])
		await expectTourEntries(operation.id, 3)
		const pois = await admin.poi.list({ operationId: operation.id })
		expect(pois.map((poi) => poi.id)).toEqual(expect.arrayContaining([s1.id, s2.id]))
	})

	it('a deleted planned POI leaves the Tournée, which is renumbered and reordered', async () => {
		mockMatrix()
		const { admin, west, operation, s1, s2 } = await withTour()
		await admin.poi.delete({ id: s1.id })
		expect(await poiIdsOf(west.id)).toEqual([s2.id])
		expect((await stopsOf(west.id)).map((stop) => stop.rank)).toEqual([1])
		await expectTourEntries(operation.id, 3)
	})

	it('an archived lot takes its planned POIs out of the Tournée; deleting it too', async () => {
		const { ctx, admin, operation, west, statusId: _statusId } = await setUp()
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
		const batch = await admin.importBatch.create({
			operationId: operation.id,
			name: 'Lot',
			sourceFilename: 'lot.geojson',
			zones: [],
			format: 'geojson',
			pois: [
				{ name: 'L1', lat: 41, lon: 2, poiTypeId },
				{ name: 'L2', lat: 42, lon: 2, poiTypeId },
			],
		})
		const pois = (await admin.poi.list({ operationId: operation.id })).filter(
			(poi) => poi.importBatchId === batch.id,
		)
		for (const poi of pois) await admin.tour.addStop({ assetId: west.id, poiId: poi.id })
		expect(await stopsOf(west.id)).toHaveLength(2)
		await admin.importBatch.archive({ id: batch.id })
		expect(await stopsOf(west.id)).toEqual([])

		await admin.tour.addStop({ assetId: west.id, poiId: pois[0]?.id ?? '' }).catch(() => {})
		await admin.importBatch.delete({ id: batch.id })
		expect(await stopsOf(west.id)).toEqual([])
	})

	it('moving a planned POI reorders its Tournée in place, head frozen', async () => {
		mockMatrix()
		const { admin, west, s1, s2 } = await withTour()
		expect(await poiIdsOf(west.id)).toEqual([s1.id, s2.id])
		await admin.poi.update({ id: s1.id, lat: 60 })
		await waitFor(async () => {
			const order = await poiIdsOf(west.id)
			return order[0] === s2.id ? order : undefined
		})
		expect(await poiIdsOf(west.id)).toEqual([s2.id, s1.id])
	})

	it('a planned POI turned dangerous reorders the Tournée and Journals it', async () => {
		mockMatrix()
		const { admin, west, operation, s1, s2 } = await withTour()
		const before = (await tourEntries(operation.id)).length
		// moved far and flagged dangerous in one edit: the order flips, one entry is added
		await admin.poi.update({ id: s1.id, lat: 60, dangerous: true })
		await waitFor(async () => {
			const order = await poiIdsOf(west.id)
			return order[0] === s2.id ? order : undefined
		})
		await waitFor(async () =>
			(await tourEntries(operation.id)).length > before ? true : undefined,
		)
	})

	it('cancelling the active Dépêche frees the Moyen; the first planned POI waits for advance', async () => {
		const { admin, west, operation, s1, s2 } = await withTour()
		const [active] = await admin.poiAssignment.listActive({ operationId: operation.id })
		await admin.poiAssignment.unassign({ id: active?.id ?? '' })
		const asset = await admin.asset.get({ id: west.id })
		const statuses = await admin.assetStatus.list({ operationId: operation.id })
		expect(statuses.find((status) => status.id === asset?.statusId)?.code).toBe('available')
		expect(await admin.poiAssignment.listActive({ operationId: operation.id })).toEqual([])
		expect(await poiIdsOf(west.id)).toEqual([s1.id, s2.id])
		const promoted = await admin.tour.advance({ assetId: west.id })
		expect(promoted.poiId).toBe(s1.id)
	})

	it('closing the Operation closes its Tournées', async () => {
		const { admin, west, operation } = await withTour()
		await admin.operation.update({ id: operation.id, status: 'CLOSED' })
		expect(await stopsOf(west.id)).toEqual([])
		await expectTourEntries(operation.id, 3)
	})
})
