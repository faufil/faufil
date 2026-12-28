import { AsyncLocalStorage } from 'node:async_hooks'
import {
	assetPositionHistory,
	assetPositions,
	db,
	eq,
	importBatches,
	pointsOfInterest,
	pool,
	zones,
} from '@faufil/db'

import { afterAll, describe, expect, it, vi } from 'vitest'

import { realtimeEventBus } from '../realtime-events'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	defaultZoneTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// Two writes trusted `input.operationId` without checking that the ids
// they carry belong to it (every other write already checked).

async function twoUnrelatedOperations() {
	const own = await signUpAndAuthenticate()
	const ownOrg = await createOrganizationAs(own.ctx)
	const { operation, asset } = await createOperationWithAssetAs(own.ctx, ownOrg.id)

	const other = await signUpAndAuthenticate()
	const otherOrg = await createOrganizationAs(other.ctx)
	const { operation: otherOperation } = await createOperationWithAssetAs(other.ctx, otherOrg.id)

	return { own, operation, asset, other, otherOperation }
}

// `countPoolQueries`, restricted to the queries whose SQL names `table`: the import's
// Journal write runs without being awaited, so a total count would depend on timing.
async function countQueriesOn(table: string, run: () => Promise<unknown>) {
	const measuring = new AsyncLocalStorage<true>()
	const query = pool.query.bind(pool)
	let count = 0
	const spy = vi.spyOn(pool, 'query').mockImplementation(((...args: Parameters<typeof query>) => {
		const [sql] = args as unknown as [string | { text?: string }]
		const text = typeof sql === 'string' ? sql : (sql?.text ?? '')
		if (measuring.getStore() && text.includes(`"${table}"`)) count++
		return query(...args)
	}) as typeof pool.query)
	try {
		await measuring.run(true, run)
	} finally {
		spy.mockRestore()
	}
	return count
}

const square = {
	type: 'Polygon' as const,
	coordinates: [
		[
			[2.35, 48.85],
			[2.36, 48.85],
			[2.36, 48.86],
			[2.35, 48.86],
			[2.35, 48.85],
		] as [number, number][],
	],
}

describe('position.setManualPosition with another Operation', () => {
	it('answers NOT_FOUND, writes nothing and emits nothing', async () => {
		const { own, asset, otherOperation } = await twoUnrelatedOperations()
		const emitted: unknown[] = []
		const listener = (event: { type: string; assetId?: string }) => {
			if (event.assetId === asset.id) emitted.push(event)
		}
		realtimeEventBus.emitter.on('event', listener)

		try {
			await expect(
				createCaller(own.ctx).position.setManualPosition({
					operationId: otherOperation.id,
					assetId: asset.id,
					lat: 48.0,
					lon: 2.0,
				}),
			).rejects.toMatchObject({ code: 'NOT_FOUND' })
		} finally {
			realtimeEventBus.emitter.off('event', listener)
		}

		expect(
			await db.select().from(assetPositions).where(eq(assetPositions.assetId, asset.id)),
		).toHaveLength(0)
		expect(
			await db
				.select()
				.from(assetPositionHistory)
				.where(eq(assetPositionHistory.assetId, asset.id)),
		).toHaveLength(0)
		expect(emitted).toHaveLength(0)
	})
})

describe('importBatch.create with a Type of another Operation', () => {
	async function expectNothingWritten(operationId: string) {
		expect(
			await db.select().from(importBatches).where(eq(importBatches.operationId, operationId)),
		).toHaveLength(0)
		expect(
			await db.select().from(pointsOfInterest).where(eq(pointsOfInterest.operationId, operationId)),
		).toHaveLength(0)
		expect(await db.select().from(zones).where(eq(zones.operationId, operationId))).toHaveLength(0)
	}

	const base = { name: 'Lot', sourceFilename: 'x.geojson', format: 'geojson' as const }

	it('refuses a POI Type of another Operation, among valid ones', async () => {
		const { own, operation, other, otherOperation } = await twoUnrelatedOperations()
		const ownPoiTypeId = await defaultPoiTypeId(own.ctx, operation.id)
		const foreignPoiTypeId = await defaultPoiTypeId(other.ctx, otherOperation.id)

		await expect(
			createCaller(own.ctx).importBatch.create({
				...base,
				operationId: operation.id,
				pois: [
					{ name: 'A', lat: 48.85, lon: 2.35, poiTypeId: ownPoiTypeId },
					{ name: 'B', lat: 48.86, lon: 2.36, poiTypeId: foreignPoiTypeId },
				],
				zones: [],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		await expectNothingWritten(operation.id)
	})

	it('refuses an unknown POI Type', async () => {
		const { own, operation } = await twoUnrelatedOperations()

		await expect(
			createCaller(own.ctx).importBatch.create({
				...base,
				operationId: operation.id,
				pois: [{ name: 'A', lat: 48.85, lon: 2.35, poiTypeId: crypto.randomUUID() }],
				zones: [],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		await expectNothingWritten(operation.id)
	})

	it('refuses a Zone Type of another Operation', async () => {
		const { own, operation, other, otherOperation } = await twoUnrelatedOperations()

		await expect(
			createCaller(own.ctx).importBatch.create({
				...base,
				operationId: operation.id,
				pois: [],
				zoneTypeId: await defaultZoneTypeId(other.ctx, otherOperation.id),
				zones: [{ name: 'Secteur', geometry: square }],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		await expectNothingWritten(operation.id)
	})

	it('refuses a Zone Type of another Operation sent with POIs only', async () => {
		const { own, operation, other, otherOperation } = await twoUnrelatedOperations()

		await expect(
			createCaller(own.ctx).importBatch.create({
				...base,
				operationId: operation.id,
				pois: [
					{
						name: 'A',
						lat: 48.85,
						lon: 2.35,
						poiTypeId: await defaultPoiTypeId(own.ctx, operation.id),
					},
				],
				zoneTypeId: await defaultZoneTypeId(other.ctx, otherOperation.id),
				zones: [],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		await expectNothingWritten(operation.id)
	})

	it('refuses an unknown Zone Type', async () => {
		const { own, operation } = await twoUnrelatedOperations()

		await expect(
			createCaller(own.ctx).importBatch.create({
				...base,
				operationId: operation.id,
				pois: [],
				zoneTypeId: crypto.randomUUID(),
				zones: [{ name: 'Secteur', geometry: square }],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		await expectNothingWritten(operation.id)
	})

	it('checks every POI Type of a 500-point lot in one query', async () => {
		const { own, operation } = await twoUnrelatedOperations()
		const caller = createCaller(own.ctx)
		const types = await caller.poiType.list({ operationId: operation.id })
		while (types.length < 3) {
			types.push(
				await caller.poiType.create({
					operationId: operation.id,
					name: `Type ${types.length}`,
					icon: 'Truck',
					color: '#336699',
				}),
			)
		}
		const pois = Array.from({ length: 500 }, (_, index) => ({
			name: `Point ${index}`,
			lat: 48.85,
			lon: 2.35,
			poiTypeId: types[index % 3]?.id ?? '',
		}))

		const poiTypeQueries = await countQueriesOn('poi_types', () =>
			caller.importBatch.create({ ...base, operationId: operation.id, pois, zones: [] }),
		)

		// One `IN (…)` over the distinct Types, not one query per point or per Type.
		expect(poiTypeQueries).toBe(1)
		expect(
			await db
				.select()
				.from(pointsOfInterest)
				.where(eq(pointsOfInterest.operationId, operation.id)),
		).toHaveLength(500)
	})
})
