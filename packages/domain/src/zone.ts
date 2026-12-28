import { z } from 'zod'
import { MAX_SHORT_TEXT_LENGTH } from './text-bounds'
import { requireUpdateFields } from './update-input'

// §5.3 — a Zone's kind. Pre-filled from the chosen Zone Type's
// `defaultKind` at drawing time, then independent (overridable per Zone): the
// same Zone Type can still yield an `interdite` Zone one time and an
// `information` Zone another, by overriding rather than deciding blind.
export const zoneKindSchema = z.enum(['interdite', 'information'])
export type ZoneKind = z.infer<typeof zoneKindSchema>

export const zoneStatusSchema = z.enum(['actif', 'levé'])
export type ZoneStatus = z.infer<typeof zoneStatusSchema>

// GeoJSON Polygon — no PostGIS column, no spatial query needed this pass
// (§5.3). A minimal shape check (ring count/point tuples), not a
// full RFC 7946 validator. Unbounded: read back as-is regardless of vertex
// count, since `import-batch.ts` inserts Zone geometry straight from a parsed
// file without going through `createZoneInputSchema` below — the per-ring cap
// only guards hand-drawn/edited input, see `zoneGeometryInputSchema`.
export const zoneGeometrySchema = z.object({
	type: z.literal('Polygon'),
	coordinates: z.array(z.array(z.tuple([z.number(), z.number()])).min(4)).min(1),
})
export type ZoneGeometry = z.infer<typeof zoneGeometrySchema>

// `.max(1000)` per ring: no legitimate hand-drawn or edited Zone
// needs more vertices than that, and an unbounded polygon is replayed on
// every client's map and fed to every routing recompute. Input
// only — see `zoneGeometrySchema`'s own comment for why output stays
// unbounded.
export const zoneGeometryInputSchema = z.object({
	type: z.literal('Polygon'),
	coordinates: z
		.array(
			z
				.array(z.tuple([z.number(), z.number()]))
				.min(4)
				.max(1000),
		)
		.min(1),
})

// CONTEXT.md — Zone: a polygon drawn on the Operation's map, `interdite`
// (blocking) or `information` (purely visual). Scoped to `operationId` only —
// visible to every participating Organization without restriction, same as
// POI. Distinct from POI, which stays strictly point-only.
export const zoneSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	// Unbounded on read, same reasoning as `zoneGeometrySchema` above:
	// the cap guards new writes only.
	name: z.string().min(1),
	type: zoneKindSchema,
	zoneTypeId: z.string().uuid(),
	geometry: zoneGeometrySchema,
	status: zoneStatusSchema,
	// /§6 — same shape as `pointsOfInterest`'s own pair (see
	// poi.ts's comment): null for a hand-drawn Zone, otherwise the Lot d'import
	// that created it; `archivedAt` set once by `importBatch.delete` when this
	// Zone couldn't be hard-deleted with the rest of its lot.
	importBatchId: z.string().uuid().nullable(),
	archivedAt: z.date().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type Zone = z.infer<typeof zoneSchema>

export const createZoneInputSchema = z.object({
	operationId: z.string().uuid(),
	name: z.string().min(1).max(MAX_SHORT_TEXT_LENGTH),
	// When omitted, zone.create seeds this from the chosen Zone
	// Type's `defaultKind` (not a hardcoded value); an explicit value overrides.
	type: zoneKindSchema.optional(),
	zoneTypeId: z.string().uuid(),
	geometry: zoneGeometryInputSchema,
})
export type CreateZoneInput = z.infer<typeof createZoneInputSchema>

export const updateZoneInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().min(1).max(MAX_SHORT_TEXT_LENGTH).optional(),
		type: zoneKindSchema.optional(),
		zoneTypeId: z.string().uuid().optional(),
		// Vertex editing — replaces the whole polygon wholesale, no partial
		// per-vertex diffing.
		geometry: zoneGeometryInputSchema.optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdateZoneInput = z.infer<typeof updateZoneInputSchema>

// "Lever la zone" / "Réactiver la zone" — an explicit target status (not a
// bare toggle) so the client's context-menu label always matches what the
// mutation will actually do.
export const setZoneStatusInputSchema = z.object({
	id: z.string().uuid(),
	status: zoneStatusSchema,
})
export type SetZoneStatusInput = z.infer<typeof setZoneStatusInputSchema>

// CONTEXT.md — Zone Status Change: append-only history row of a Zone's status
// transitions, deliberately outside the §2.7 GDPR retention pipeline —
// a map administration action, not nominative field tracking.
export const zoneStatusChangeSchema = z.object({
	id: z.string().uuid(),
	zoneId: z.string().uuid(),
	status: zoneStatusSchema,
	changedByUserId: z.string().nullable(),
	changedAt: z.date(),
	createdAt: z.date(),
})
export type ZoneStatusChange = z.infer<typeof zoneStatusChangeSchema>
