import { describe, expect, it } from 'vitest'

import { IMPORT_BATCH_MAX_FEATURES, createImportBatchInputSchema } from './import-batch'

function makePoiFeature(n: number) {
	return { name: `POI ${n}`, lat: 48.85, lon: 2.35, poiTypeId: crypto.randomUUID() }
}

describe('createImportBatchInputSchema', () => {
	const base = {
		operationId: crypto.randomUUID(),
		name: 'Points d’eau pompiers',
		sourceFilename: 'points-eau.geojson',
		format: 'geojson' as const,
	}

	it('accepts a batch carrying only POI features', () => {
		const result = createImportBatchInputSchema.safeParse({
			...base,
			pois: [makePoiFeature(1), makePoiFeature(2)],
			zones: [],
		})
		expect(result.success).toBe(true)
	})

	it('accepts a batch carrying Zone features alongside a shared zoneTypeId', () => {
		const result = createImportBatchInputSchema.safeParse({
			...base,
			pois: [],
			zoneTypeId: crypto.randomUUID(),
			zones: [
				{
					name: 'Secteur 1',
					geometry: {
						type: 'Polygon',
						coordinates: [
							[
								[2.35, 48.85],
								[2.36, 48.85],
								[2.36, 48.86],
								[2.35, 48.86],
								[2.35, 48.85],
							],
						],
					},
				},
			],
		})
		expect(result.success).toBe(true)
	})

	it('rejects an empty batch (no POI, no Zone)', () => {
		const result = createImportBatchInputSchema.safeParse({ ...base, pois: [], zones: [] })
		expect(result.success).toBe(false)
	})

	it('rejects Zone features with no zoneTypeId (design 3d: one Type shared by every Zone)', () => {
		const result = createImportBatchInputSchema.safeParse({
			...base,
			pois: [],
			zones: [
				{
					name: 'Secteur 1',
					geometry: {
						type: 'Polygon',
						coordinates: [
							[
								[2.35, 48.85],
								[2.36, 48.85],
								[2.36, 48.86],
								[2.35, 48.86],
								[2.35, 48.85],
							],
						],
					},
				},
			],
		})
		expect(result.success).toBe(false)
	})

	it('rejects a batch above IMPORT_BATCH_MAX_FEATURES (design 3g)', () => {
		const pois = Array.from({ length: IMPORT_BATCH_MAX_FEATURES + 1 }, (_, i) => makePoiFeature(i))
		const result = createImportBatchInputSchema.safeParse({ ...base, pois, zones: [] })
		expect(result.success).toBe(false)
	})

	it('accepts a batch at exactly IMPORT_BATCH_MAX_FEATURES', () => {
		const pois = Array.from({ length: IMPORT_BATCH_MAX_FEATURES }, (_, i) => makePoiFeature(i))
		const result = createImportBatchInputSchema.safeParse({ ...base, pois, zones: [] })
		expect(result.success).toBe(true)
	})
})
