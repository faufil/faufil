import { z } from 'zod'

import { MAX_SHORT_TEXT_LENGTH } from './text-bounds'
import { requireUpdateFields } from './update-input'

// CONTEXT.md — Point d'intérêt: operator-placed map annotation, independent of any
// Asset/Tracker. Strictly point-only (the old point/ligne/zone
// geometry kind is gone: Zone is now its own entity, see zone.ts, never a POI shape).
export const poiSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	// Unbounded on read: `MAX_SHORT_TEXT_LENGTH` gates new writes
	// (createPoiInputSchema/updatePoiInputSchema below), not this output
	// schema, so a pre-existing over-limit row (or one written through
	// import-batch.ts's direct insert, which bypasses the input schema)
	// still reads back instead of 500ing poi.list for everyone.
	name: z.string().min(1),
	poiTypeId: z.string().uuid(),
	lat: z.number().nullable(),
	lon: z.number().nullable(),
	// server-computed by reverse-geocoding lat/lon, off the critical
	// path; never client-written. Null means no address (geocoder unavailable, or
	// a spot that genuinely has none) — the two aren't distinguished.
	address: z.string().nullable(),
	dangerous: z.boolean(),
	// Nullable: null for PC-created POIs and every POI created
	// before this field existed. Only ever set for POIs created through the
	// field (Membre) self-service door — see poi.create's own comment.
	createdByUserId: z.string().nullable(),
	// A POI posed on the fly by "Aller ici"/Alt+clic droit, hidden by
	// `poi.list` once no active dispatch targets it anymore, never deleted. See
	// `points_of_interest.temporary`'s own comment (packages/db/src/schema/geo.ts).
	temporary: z.boolean(),
	// Null for a hand-placed POI; the Lot d'import that
	// created this one otherwise. See `points_of_interest.importBatchId`'s own
	// comment.
	importBatchId: z.string().uuid().nullable(),
	// Set once, by `importBatch.delete`, when this POI
	// couldn't be hard-deleted with the rest of its lot. See
	// `points_of_interest.archivedAt`'s own comment.
	archivedAt: z.date().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type Poi = z.infer<typeof poiSchema>

export const createPoiInputSchema = z.object({
	// The POI's own id, supplied by the client. Optional: App PC and every
	// existing caller omit it and the server generates one, exactly as before.
	//
	// What it buys is the one guarantee an offline queue cannot get any other way. A
	// creation sent from a queue may be killed between the request leaving and the
	// response arriving: the POI exists server-side, the client never learned its id, and
	// a retry on relaunch would create a second one. With the id fixed *before* the first
	// attempt, a retry is the same row — the insert conflicts on the primary key and the
	// server hands back what is already there. Exactly-once by construction, rather than
	// by a dedup table that would need its own retention.
	id: z.string().uuid().optional(),
	operationId: z.string().uuid(),
	name: z.string().min(1).max(MAX_SHORT_TEXT_LENGTH),
	poiTypeId: z.string().uuid(),
	lat: z.number(),
	lon: z.number(),
	// App Terrain's field-creation gesture sets this at creation time
	// (name/type/position/dangerous all in one step); App PC's existing
	// create-then-edit flow leaves it at its default and sets it via a
	// follow-up poi.update instead, same as before this ticket.
	// When omitted, poi.create seeds it from the chosen POI
	// Type's `dangerous` default (not a hardcoded `false`); an explicit value
	// here — including `false` — always overrides the Type.
	dangerous: z.boolean().optional(),
})
export type CreatePoiInput = z.infer<typeof createPoiInputSchema>

export const updatePoiInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().min(1).max(MAX_SHORT_TEXT_LENGTH).optional(),
		poiTypeId: z.string().uuid().optional(),
		dangerous: z.boolean().optional(),
		lat: z.number().optional(),
		lon: z.number().optional(),
		// "Conserver ce point": the only way `temporary` ever flips
		// back to false. The reverse (permanent → temporary) is accepted by this
		// schema with no interface to trigger it, same latitude as every other
		// field here.
		temporary: z.boolean().optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdatePoiInput = z.infer<typeof updatePoiInputSchema>
