import { z } from 'zod'

// CONTEXT.md — POI Assignment: timestamped Asset↔destination dispatch (§5.3 "Demande de
// rendu à un point"), exclusive on the Asset side only (`endedAt: null` means active). Not
// to be confused with Assignment (User↔Asset).
//
// The destination is polymorphic: a fixed POI, or another Asset in
// motion (`targetAssetId`). Exactly one is non-null, also enforced by a DB CHECK (0023).
export const poiAssignmentSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	poiId: z.string().uuid().nullable(),
	targetAssetId: z.string().uuid().nullable(),
	assetId: z.string().uuid(),
	startedAt: z.date(),
	endedAt: z.date().nullable(),
	acknowledgedAt: z.date().nullable(),
	arrivedAt: z.date().nullable(),
	// straight-line distance from the Asset's position to the destination,
	// captured once (either at creation, or at the first route computation where the
	// Asset's position becomes known) — the dispatch progress bar's fixed reference
	// point. Null until that first capture; never recomputed afterward, even as a
	// moving target's own distance changes turn by turn.
	initialDistanceMeters: z.number().nonnegative().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type PoiAssignment = z.infer<typeof poiAssignmentSchema>

// Exactly one of poiId/targetAssetId, mirroring the DB CHECK above.
export const createPoiAssignmentInputSchema = z
	.object({
		// The dispatch's own id, supplied by the client. Optional: App
		// PC's dispatch dialog omits it and the server generates one, exactly as before
		// poi.create's own `id` added this same door. The field self-assign door
		// is the one that needs it: the field outbox resends a self-assign whose
		// outcome an app kill left unknown, and with the id fixed before the first attempt,
		// a resend lands on the same row instead of a second dispatch.
		id: z.string().uuid().optional(),
		assetId: z.string().uuid(),
		poiId: z.string().uuid().optional(),
		targetAssetId: z.string().uuid().optional(),
	})
	.refine((data) => (data.poiId !== undefined) !== (data.targetAssetId !== undefined), {
		message: 'Exactly one of poiId or targetAssetId must be provided',
	})
export type CreatePoiAssignmentInput = z.infer<typeof createPoiAssignmentInputSchema>

// "poser et dépêcher": "Aller ici" and Alt+clic droit pose a `temporary` POI and
// dispatch every selected Asset to it, in one transaction. `id` is the POI's own id
// (offline outbox idempotency): a resend lands on the same POI, never a second point.
export const placeTemporaryPoiAndDispatchInputSchema = z.object({
	id: z.string().uuid().optional(),
	operationId: z.string().uuid(),
	lat: z.number(),
	lon: z.number(),
	name: z.string().min(1),
	poiTypeId: z.string().uuid(),
	assetIds: z.array(z.string().uuid()).min(1),
})
export type PlaceTemporaryPoiAndDispatchInput = z.infer<
	typeof placeTemporaryPoiAndDispatchInputSchema
>

// The key a phone shows one arrival notification under, whichever door
// brought it (its own detection, the realtime event, the push's `collapseKey`).
export function poiArrivalCollapseKey(poiAssignmentId: string): string {
	return `poi-arrival:${poiAssignmentId}`
}
