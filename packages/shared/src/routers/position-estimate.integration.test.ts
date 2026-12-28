import {
	assetPositionHistory,
	assetPositions,
	assetTypes,
	assets,
	db,
	eq,
	poiAssignments,
	pool,
} from '@faufil/db'
import type { AssetTypeProfile } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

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

const MINUTE = 60_000
const KM_PER_DEGREE_LAT = (6_371_000 * Math.PI) / 180 / 1000

async function setUp(profile: AssetTypeProfile) {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	await db.update(assetTypes).set({ profile }).where(eq(assetTypes.id, asset.assetTypeId))
	return { ctx, caller: createCaller(ctx), operation, asset }
}

async function placeAsset(
	operationId: string,
	assetId: string,
	position: { lat: number; lon: number; speed: number | null; minutesAgo: number },
) {
	await db.insert(assetPositions).values({
		assetId,
		operationId,
		lat: position.lat,
		lon: position.lon,
		accuracy: 5,
		speed: position.speed,
		lastCapturedAt: new Date(Date.now() - position.minutesAgo * MINUTE),
	})
}

describe('routing.reachableArea', () => {
	it('is none for a fresh position, and without any position', async () => {
		const { caller, operation, asset } = await setUp('vehicle')
		const query = { operationId: operation.id, assetId: asset.id }
		expect(await caller.routing.reachableArea(query)).toEqual({ status: 'none' })
		await placeAsset(operation.id, asset.id, { lat: 48.85, lon: 2.35, speed: 10, minutesAgo: 1 })
		expect(await caller.routing.reachableArea(query)).toEqual({ status: 'none' })
	})

	it('is none for a Moyen in Pause', async () => {
		const { caller, operation, asset } = await setUp('nautical')
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const pause = statuses.find((status) => status.code === 'unavailable')
		await db.update(assets).set({ statusId: pause?.id }).where(eq(assets.id, asset.id))
		await placeAsset(operation.id, asset.id, { lat: 48.85, lon: 2.35, speed: 2, minutesAgo: 18 })
		expect(
			await caller.routing.reachableArea({ operationId: operation.id, assetId: asset.id }),
		).toEqual({ status: 'none' })
	})

	it('draws a circle of last speed × age for a nautical Moyen', async () => {
		const { caller, operation, asset } = await setUp('nautical')
		await placeAsset(operation.id, asset.id, { lat: 48.85, lon: 2.35, speed: 2, minutesAgo: 18 })
		const result = await caller.routing.reachableArea({
			operationId: operation.id,
			assetId: asset.id,
		})
		expect(result.status).toBe('circle')
		expect(result.status === 'circle' && result.radiusMeters).toBeCloseTo(2 * 18 * 60, -1)
	})

	it('refuses a user outside the Operation', async () => {
		const { operation, asset } = await setUp('vehicle')
		const { ctx: outsiderCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(outsiderCtx).routing.reachableArea({
				operationId: operation.id,
				assetId: asset.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('position.listAverageSpeeds', () => {
	async function dispatch(
		ctx: Parameters<typeof defaultPoiTypeId>[0],
		operationId: string,
		assetId: string,
		startedAt: Date,
	) {
		const poi = await createCaller(ctx).poi.create({
			operationId,
			name: 'Point de rendez-vous',
			poiTypeId: await defaultPoiTypeId(ctx, operationId),
			lat: 49,
			lon: 2.35,
		})
		await db.insert(poiAssignments).values({
			id: crypto.randomUUID(),
			operationId,
			poiId: poi.id,
			assetId,
			startedAt,
		})
	}

	it('counts stops: 10 km in 20 minutes, 5 of them stopped, is 30 km/h', async () => {
		const { ctx, caller, operation, asset } = await setUp('vehicle')
		const startedAt = new Date(Date.now() - 25 * MINUTE)
		await dispatch(ctx, operation.id, asset.id, startedAt)
		const half = 5 / KM_PER_DEGREE_LAT
		const trace = [
			{ minutes: -5, lat: 48 }, // before the dispatch: ignored
			{ minutes: 0, lat: 48.5 },
			{ minutes: 7, lat: 48.5 + half },
			{ minutes: 12, lat: 48.5 + half },
			{ minutes: 20, lat: 48.5 + 2 * half },
		]
		await db.insert(assetPositionHistory).values(
			trace.map((point) => ({
				id: crypto.randomUUID(),
				assetId: asset.id,
				operationId: operation.id,
				lat: point.lat,
				lon: 2.35,
				capturedAt: new Date(startedAt.getTime() + point.minutes * MINUTE),
			})),
		)
		await placeAsset(operation.id, asset.id, {
			lat: 48.5 + 2 * half,
			lon: 2.35,
			speed: 0,
			minutesAgo: 5,
		})

		const [speed, ...others] = await caller.position.listAverageSpeeds({
			operationId: operation.id,
		})
		expect(others).toEqual([])
		expect(speed?.assetId).toBe(asset.id)
		expect((speed?.speedMetersPerSecond ?? 0) * 3.6).toBeCloseTo(30, 3)
	})

	it('leaves out a Moyen without a dispatch or with a fresh position', async () => {
		const { ctx, caller, operation, asset } = await setUp('vehicle')
		await placeAsset(operation.id, asset.id, { lat: 48.5, lon: 2.35, speed: 5, minutesAgo: 10 })
		expect(await caller.position.listAverageSpeeds({ operationId: operation.id })).toEqual([])
		await dispatch(ctx, operation.id, asset.id, new Date(Date.now() - 30 * MINUTE))
		await db
			.update(assetPositions)
			.set({ lastCapturedAt: new Date() })
			.where(eq(assetPositions.assetId, asset.id))
		expect(await caller.position.listAverageSpeeds({ operationId: operation.id })).toEqual([])
	})

	it('is null when the Trace has fewer than two points', async () => {
		const { ctx, caller, operation, asset } = await setUp('pedestrian')
		await dispatch(ctx, operation.id, asset.id, new Date(Date.now() - 30 * MINUTE))
		await placeAsset(operation.id, asset.id, { lat: 48.5, lon: 2.35, speed: 1, minutesAgo: 10 })
		expect(await caller.position.listAverageSpeeds({ operationId: operation.id })).toEqual([
			{ assetId: asset.id, speedMetersPerSecond: null },
		])
	})

	it('refuses a user outside the Operation', async () => {
		const { operation } = await setUp('vehicle')
		const { ctx: outsiderCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(outsiderCtx).position.listAverageSpeeds({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
