import { z } from 'zod'

import { assetTypeProfileSchema } from './asset-type'
import { routeGeometrySchema, routeStatusSchema, routeStepSchema } from './routing'

// §5.4 — append-only history of route computations for a POI Assignment (one row per
// computation, initial + each manual recalculation, never overwritten). `activeZoneIds` is
// a snapshot of the `interdite` Zones active at computation time — explicit traceability so
// what was proposed, and on what basis, can be reconstructed later. Same append-only shape
// as CONTEXT.md's Zone Status Change.
export const poiAssignmentRouteSchema = z.object({
	id: z.string().uuid(),
	poiAssignmentId: z.string().uuid(),
	status: routeStatusSchema,
	geometry: routeGeometrySchema.nullable(),
	// ORS's own summary duration/distance, null whenever status !== 'ok'
	// or ORS omitted them.
	durationSeconds: z.number().nonnegative().nullable(),
	distanceMeters: z.number().nonnegative().nullable(),
	// ORS's own turn-by-turn steps (App Terrain's Navigation-mode "next
	// instruction" banner). Null whenever status !== 'ok'; an empty array when ORS
	// returned a route with no steps (nautical/aerial straight-line, or an engine
	// that answered with geometry but no segments) — either way the client shows no
	// banner, never crashes.
	steps: z.array(routeStepSchema).nullable(),
	profile: assetTypeProfileSchema,
	activeZoneIds: z.array(z.string().uuid()),
	computedAt: z.date(),
	createdAt: z.date(),
})
export type PoiAssignmentRoute = z.infer<typeof poiAssignmentRouteSchema>
