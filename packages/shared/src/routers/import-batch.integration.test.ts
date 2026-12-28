import {
	db,
	eq,
	importBatches,
	logEntries,
	operationMembers,
	pointsOfInterest,
	pool,
	zones,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import { journalLinesOf } from '../testing/journal-lines'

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

describe('importBatch router', () => {
	it('create inserts every POI/Zone feature, tagged with the new lot, and logs one Journal entry', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Import Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
		const zoneTypeId = await defaultZoneTypeId(ctx, operation.id)

		const batch = await caller.importBatch.create({
			operationId: operation.id,
			name: 'Points d’eau pompiers',
			sourceFilename: 'points-eau.geojson',
			format: 'geojson',
			pois: [
				{ name: 'Point 1', lat: 48.85, lon: 2.35, poiTypeId },
				{ name: 'Point 2', lat: 48.86, lon: 2.36, poiTypeId },
			],
			zoneTypeId,
			zones: [{ name: 'Secteur 1', geometry: square }],
		})
		expect(batch.name).toBe('Points d’eau pompiers')
		expect(batch.organizationId).toBe(org.id)
		expect(batch.createdByUserId).toBe(userId)
		expect(batch.archivedAt).toBeNull()

		const pois = await caller.poi.list({ operationId: operation.id })
		expect(pois.filter((poi) => poi.importBatchId === batch.id)).toHaveLength(2)

		const zonesList = await caller.zone.list({ operationId: operation.id })
		expect(zonesList.filter((zone) => zone.importBatchId === batch.id)).toHaveLength(1)

		const summaries = await caller.importBatch.list({ operationId: operation.id })
		const summary = summaries.find((row) => row.id === batch.id)
		expect(summary).toMatchObject({ poiCount: 2, zoneCount: 1 })

		// One Journal line per import, not per row (router comment); not awaited.
		await journalLinesOf(operation.id, 'IMPORT_BATCH_CREATED')
		const entries = await db.select().from(logEntries).where(eq(logEntries.targetId, batch.id))
		expect(entries.map((entry) => entry.code)).toEqual(['IMPORT_BATCH_CREATED'])
	})

	it('create rejects a Member (Operation-Role gate, FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Import Auth Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const poiTypeId = await defaultPoiTypeId(adminCtx, operation.id)

		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		const memberCaller = createCaller(memberCtx)

		await expect(
			memberCaller.importBatch.create({
				operationId: operation.id,
				name: 'Should not exist',
				sourceFilename: 'x.geojson',
				format: 'geojson',
				pois: [{ name: 'Point', lat: 48.85, lon: 2.35, poiTypeId }],
				zones: [],
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('archive/unarchive hides and restores every POI/Zone of the lot for every viewer', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Import Archive Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)

		const batch = await caller.importBatch.create({
			operationId: operation.id,
			name: 'Lot à masquer',
			sourceFilename: 'x.geojson',
			format: 'geojson',
			pois: [{ name: 'Point', lat: 48.85, lon: 2.35, poiTypeId }],
			zones: [],
		})

		const archived = await caller.importBatch.archive({ id: batch.id })
		expect(archived.archivedAt).not.toBeNull()

		const hiddenList = await caller.poi.list({ operationId: operation.id })
		expect(hiddenList.some((poi) => poi.importBatchId === batch.id)).toBe(false)

		const restored = await caller.importBatch.unarchive({ id: batch.id })
		expect(restored.archivedAt).toBeNull()

		const restoredList = await caller.poi.list({ operationId: operation.id })
		expect(restoredList.some((poi) => poi.importBatchId === batch.id)).toBe(true)
	})

	it('rename updates the lot name, nothing else', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Import Rename Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
		const batch = await caller.importBatch.create({
			operationId: operation.id,
			name: 'Ancien nom',
			sourceFilename: 'x.geojson',
			format: 'geojson',
			pois: [{ name: 'Point', lat: 48.85, lon: 2.35, poiTypeId }],
			zones: [],
		})

		const renamed = await caller.importBatch.rename({ id: batch.id, name: 'Nouveau nom' })
		expect(renamed.name).toBe('Nouveau nom')
		expect(renamed.sourceFilename).toBe(batch.sourceFilename)
	})

	it('delete hard-deletes an untouched lot entirely', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Import Delete Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
		const zoneTypeId = await defaultZoneTypeId(ctx, operation.id)
		const batch = await caller.importBatch.create({
			operationId: operation.id,
			name: 'Lot jamais touché',
			sourceFilename: 'x.geojson',
			format: 'geojson',
			pois: [
				{ name: 'Point 1', lat: 48.85, lon: 2.35, poiTypeId },
				{ name: 'Point 2', lat: 48.86, lon: 2.36, poiTypeId },
			],
			zoneTypeId,
			zones: [{ name: 'Secteur', geometry: square }],
		})

		const preview = await caller.importBatch.previewDelete({ id: batch.id })
		expect(preview).toEqual({
			deletedPoiCount: 2,
			deletedZoneCount: 1,
			archivedPoiCount: 0,
			archivedZoneCount: 0,
		})
		// The preview is read-only — the batch must still exist afterward.
		const [afterPreview] = await db
			.select()
			.from(importBatches)
			.where(eq(importBatches.id, batch.id))
		expect(afterPreview).toBeDefined()

		const result = await caller.importBatch.delete({ id: batch.id })
		expect(result).toEqual(preview)

		const [batchRow] = await db.select().from(importBatches).where(eq(importBatches.id, batch.id))
		expect(batchRow).toBeUndefined()

		const remainingPois = await db
			.select()
			.from(pointsOfInterest)
			.where(eq(pointsOfInterest.importBatchId, batch.id))
		expect(remainingPois).toHaveLength(0)
		const remainingZones = await db.select().from(zones).where(eq(zones.importBatchId, batch.id))
		expect(remainingZones).toHaveLength(0)
	})

	it('delete archives (never hard-deletes) a POI referenced by an active dispatch', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)

		const batch = await caller.importBatch.create({
			operationId: operation.id,
			name: 'Lot avec dépêche',
			sourceFilename: 'x.geojson',
			format: 'geojson',
			pois: [{ name: 'Poste', lat: 48.85, lon: 2.35, poiTypeId }],
			zones: [],
		})
		const [importedPoi] = await db
			.select()
			.from(pointsOfInterest)
			.where(eq(pointsOfInterest.importBatchId, batch.id))
		if (!importedPoi) throw new Error('expected the imported POI to exist')

		await caller.poiAssignment.assign({ poiId: importedPoi.id, assetId: asset.id })

		const result = await caller.importBatch.delete({ id: batch.id })
		expect(result).toEqual({
			deletedPoiCount: 0,
			deletedZoneCount: 0,
			archivedPoiCount: 1,
			archivedZoneCount: 0,
		})

		const [poiRow] = await db
			.select()
			.from(pointsOfInterest)
			.where(eq(pointsOfInterest.id, importedPoi.id))
		expect(poiRow?.archivedAt).not.toBeNull()

		// Archived — never listed again, even though its dispatch is still active.
		const list = await caller.poi.list({ operationId: operation.id })
		expect(list.some((poi) => poi.id === importedPoi.id)).toBe(false)

		// The batch row itself is gone; the archived POI's own FK went null.
		const [batchRow] = await db.select().from(importBatches).where(eq(importBatches.id, batch.id))
		expect(batchRow).toBeUndefined()
	})
})
