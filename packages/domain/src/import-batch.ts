import { z } from 'zod'

import { zoneGeometrySchema } from './zone'

// CONTEXT.md, Lot d'import: the provenance of a GeoJSON/KML
// import, grouping the POI/Zones it created for display, masking and reversal
// — nothing else. Never a generic manual grouping concept.
export const importFormatSchema = z.enum(['geojson', 'kml'])
export type ImportFormat = z.infer<typeof importFormatSchema>

// §"Ce qu'il faut construire" — the wizard's own stated ceiling: an import
// above this is refused outright, no partial import offered. Enforced both
// client-side (the wizard's step 3 "Importer" button) and server-side
// (`importBatch.create`, defense in depth — a client is never the sole gate on
// its own request size).
export const IMPORT_BATCH_MAX_FEATURES = 2000

// A point feature already resolved client-side: its name (from the source
// file's properties, or a numbered fallback — the wizard's job, not this
// schema's) and the POI Type the attribute-mapping step in the wizard chose
// for it. The server never sees the source file or its raw attributes.
export const importBatchPoiFeatureSchema = z.object({
	name: z.string().min(1),
	lat: z.number(),
	lon: z.number(),
	poiTypeId: z.string().uuid(),
})
export type ImportBatchPoiFeature = z.infer<typeof importBatchPoiFeatureSchema>

// A polygon feature, already converted to GeoJSON client-side (KML → GeoJSON,
// `@tmcw/togeojson` or equivalent, per the issue's own wizard spec) — the
// server only ever receives GeoJSON. Zones share a single Type across the
// whole batch (see `createImportBatchInputSchema.zoneTypeId` below), unlike
// POI which maps per source attribute value.
export const importBatchZoneFeatureSchema = z.object({
	name: z.string().min(1),
	geometry: zoneGeometrySchema,
})
export type ImportBatchZoneFeature = z.infer<typeof importBatchZoneFeatureSchema>

export const importBatchSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	organizationId: z.string().uuid(),
	name: z.string().min(1),
	sourceFilename: z.string().min(1),
	format: importFormatSchema,
	createdByUserId: z.string().nullable(),
	createdAt: z.date(),
	archivedAt: z.date().nullable(),
})
export type ImportBatch = z.infer<typeof importBatchSchema>

// `importBatch.list`'s own row shape — the plain row above, plus the display
// counts design 3a's table needs ("214 points · 12 zones") and the author's
// display name, both resolved server-side so the panel doesn't fan out N
// extra queries per lot.
export const importBatchSummarySchema = importBatchSchema.extend({
	poiCount: z.number().int().nonnegative(),
	zoneCount: z.number().int().nonnegative(),
	createdByUserName: z.string().nullable(),
})
export type ImportBatchSummary = z.infer<typeof importBatchSummarySchema>

// `importBatch.create` — the wizard's step 3 payload: file metadata, the lot's
// name, and the features already parsed and type-mapped client-side (points →
// POI candidates with a resolved `poiTypeId` each, polygons → Zone candidates
// sharing one `zoneTypeId`). Transactional server-side: the lot and every
// entity it carries, or nothing at all.
export const createImportBatchInputSchema = z
	.object({
		operationId: z.string().uuid(),
		name: z.string().min(1),
		sourceFilename: z.string().min(1),
		format: importFormatSchema,
		pois: z.array(importBatchPoiFeatureSchema),
		// Required only when `zones` is non-empty — see the refinement below.
		zoneTypeId: z.string().uuid().optional(),
		zones: z.array(importBatchZoneFeatureSchema),
	})
	.refine((input) => input.pois.length + input.zones.length > 0, {
		message: 'An import batch must carry at least one feature.',
	})
	.refine((input) => input.pois.length + input.zones.length <= IMPORT_BATCH_MAX_FEATURES, {
		message: 'import-batch-too-large',
	})
	.refine((input) => input.zones.length === 0 || input.zoneTypeId !== undefined, {
		message: 'zoneTypeId is required when the batch carries any Zone feature.',
	})
export type CreateImportBatchInput = z.infer<typeof createImportBatchInputSchema>

// A sentinel message (same idiom as map-layer.ts's
// `INVALID_MAP_LAYER_URL_TEMPLATE`) — the client resolves this to design 3g's
// exact copy rather than displaying it raw.
export const IMPORT_BATCH_TOO_LARGE = 'import-batch-too-large'

export const renameImportBatchInputSchema = z.object({
	id: z.string().uuid(),
	name: z.string().min(1),
})
export type RenameImportBatchInput = z.infer<typeof renameImportBatchInputSchema>

// `archive`/`unarchive` both take just the id — the shared shape, named per
// the mutation's own direction so a call site can't accidentally swap them.
export const importBatchIdInputSchema = z.object({ id: z.string().uuid() })
export type ImportBatchIdInput = z.infer<typeof importBatchIdInputSchema>

// `importBatch.delete`'s result, the decompte, returned so the
// confirmation dialog's proportion bar and the toast can both read it back
// exactly as computed server-side, no client-side re-derivation.
export const deleteImportBatchResultSchema = z.object({
	deletedPoiCount: z.number().int().nonnegative(),
	deletedZoneCount: z.number().int().nonnegative(),
	archivedPoiCount: z.number().int().nonnegative(),
	archivedZoneCount: z.number().int().nonnegative(),
})
export type DeleteImportBatchResult = z.infer<typeof deleteImportBatchResultSchema>
