import {
	assetPositions,
	assetTypes,
	db,
	eq,
	operationMembers,
	operations,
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
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})
afterEach(() => {
	vi.restoreAllMocks()
})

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
	return { ctx, org, admin, operation, asset, makePoi }
}

const stopsOf = (assetId: string) =>
	db.select().from(tourStops).where(eq(tourStops.assetId, assetId)).orderBy(tourStops.rank)

describe('distribution.evaluateOrder', () => {
	it('keeps the order it receives, even a longer one, and counts the Dépêche in progress', async () => {
		const { admin, operation, asset, makePoi } = await setUp()
		const [head, far, near] = await Promise.all([
			makePoi('head', 45),
			makePoi('far', 48),
			makePoi('near', 41),
		])
		await admin.poiAssignment.assign({ poiId: head.id, assetId: asset.id })
		mockMatrix()
		const before = Date.now()
		const evaluated = await admin.distribution.evaluateOrder({
			operationId: operation.id,
			assetId: asset.id,
			poiIds: [far.id, near.id],
		})
		if (evaluated.status !== 'ok') throw new Error(evaluated.status)
		expect(evaluated.stops.map((stop) => stop.poiId)).toEqual([far.id, near.id])
		// 40 → 45 (head) → 48 → 41: 5000 + 3000, then + 7000 s. The shorter order would be 4 + 7.
		const seconds = evaluated.stops.map((stop) => ((stop.eta?.getTime() ?? 0) - before) / 1000)
		expect(seconds[0]).toBeCloseTo(8000, -1)
		expect(seconds[1]).toBeCloseTo(15_000, -1)
		expect(evaluated.totalDurationSeconds).toBe(15_000)
		expect(evaluated.totalDistanceMeters).toBe(150_000)
		// Nothing written.
		expect(await stopsOf(asset.id)).toEqual([])
	})

	it('answers « unavailable » when ORS cannot serve the Moyen', async () => {
		const { admin, operation, asset, makePoi } = await setUp()
		const poi = await makePoi('p', 41)
		vi.spyOn(matrixProvider, 'matrix').mockResolvedValue({ status: 'unavailable' })
		await expect(
			admin.distribution.evaluateOrder({
				operationId: operation.id,
				assetId: asset.id,
				poiIds: [poi.id],
			}),
		).resolves.toEqual({ status: 'unavailable' })
	})

	it('refuses a POI or a Moyen of another Operation, a closed Operation, and a Membre', async () => {
		const { admin, org, operation, asset, makePoi } = await setUp()
		const poi = await makePoi('p', 41)
		const other = await setUp()
		const foreignPoi = await other.makePoi('elsewhere', 42)
		mockMatrix()
		const input = { operationId: operation.id, assetId: asset.id, poiIds: [poi.id] }
		await expect(
			admin.distribution.evaluateOrder({ ...input, poiIds: [poi.id, foreignPoi.id] }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		await expect(
			admin.distribution.evaluateOrder({ ...input, assetId: other.asset.id }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		const { ctx: memberCtx, userId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await expect(createCaller(memberCtx).distribution.evaluateOrder(input)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})

		await db.update(operations).set({ status: 'CLOSED' }).where(eq(operations.id, operation.id))
		await expect(admin.distribution.evaluateOrder(input)).rejects.toMatchObject({
			code: 'BAD_REQUEST',
		})
	})
})

describe('distribution.applyProposal with an order changed by hand', () => {
	it('writes the ranks in the order it receives, not the proposed one', async () => {
		const { admin, operation, asset, makePoi } = await setUp()
		const [first, second, third] = await Promise.all([
			makePoi('first', 41),
			makePoi('second', 42),
			makePoi('third', 43),
		])
		mockMatrix()
		const input = {
			operationId: operation.id,
			assetIds: [asset.id],
			poiIds: [first.id, second.id, third.id],
		}
		const proposal = await admin.distribution.propose(input)
		expect(proposal.tours[0]?.stops.map((stop) => stop.poiId)).toEqual([
			first.id,
			second.id,
			third.id,
		])
		await admin.distribution.applyProposal({
			...input,
			stateToken: proposal.stateToken,
			tours: [{ assetId: asset.id, poiIds: [third.id, first.id, second.id] }],
		})
		expect((await stopsOf(asset.id)).map((stop) => [stop.poiId, stop.rank])).toEqual([
			[third.id, 1],
			[first.id, 2],
			[second.id, 3],
		])
	})
})
