import { z } from 'zod'

import type { AssetTypeProfile } from './asset-type'
import type { ZoneGeometry } from './zone'

// GeoJSON LineString — same "no PostGIS column" precedent as ZoneGeometry (§5.4).
export const routeGeometrySchema = z.object({
	type: z.literal('LineString'),
	coordinates: z.array(z.tuple([z.number(), z.number()])).min(2),
})
export type RouteGeometry = z.infer<typeof routeGeometrySchema>

// One turn-by-turn maneuver from ORS's own `segments[].steps[]`, kept so
// App Terrain's Navigation mode can surface the next instruction the way Google
// Maps/Plans does. Only the fields the banner needs are retained (ORS's `duration`
// and per-step bbox are dropped):
// - `type`: ORS's maneuver enum (0 left … 13 keep-right, see MANEUVER_TYPE_* on the
//   client) — mapped to a localized label there rather than trusting ORS's own
//   English `instruction`, since the self-hosted ORS carries no guaranteed language
//   pack.
// - `instruction`: ORS's raw English sentence, kept only as the client's fallback
//   for a maneuver `type` it doesn't recognize.
// - `name`: the road being travelled ("-" from ORS when unnamed, normalized to null).
// - `distanceMeters`: length of this step (ORS's `distance`), used both as a per-step
//   value and to sum the distance still to run before the maneuver.
// - `wayPoints`: [startIndex, endIndex] into the route geometry's own coordinate
//   array — the maneuver happens at `endIndex`, which is how the client resolves
//   "which step is next" from a live position (see computeNextManeuver).
export const routeStepSchema = z.object({
	type: z.number().int().nonnegative(),
	instruction: z.string(),
	name: z.string().nullable(),
	distanceMeters: z.number().nonnegative(),
	wayPoints: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
})
export type RouteStep = z.infer<typeof routeStepSchema>

// `computing` is a transient status a stored `poi_assignment_routes`
// row can carry while a (re)computation is in flight, never a `RoutingProvider`
// outcome itself (`RouteResult` below stays 3-valued — a provider always resolves to
// a final answer, it never reports "still working").
export const routeStatusSchema = z.enum(['computing', 'ok', 'not_found', 'unavailable'])
export type RouteStatus = z.infer<typeof routeStatusSchema>

// §5.4 — a RoutingProvider never throws for a business-level outcome (route not found,
// engine unavailable); only a discriminated result. Same spirit as LocationProvider
// (apps/field/src/lib/location/types.ts), transposed server-side.
export type RouteResult =
	// durationSeconds/distanceMeters are ORS's own
	// `properties.summary.{duration,distance}`, parsed alongside the geometry; null
	// when ORS's response omitted either (same nullable precedent as heading/speed on
	// a LocationReading — a routing engine can answer with geometry but no summary).
	| {
			status: 'ok'
			geometry: RouteGeometry
			durationSeconds: number | null
			distanceMeters: number | null
			// ORS's own `segments[].steps[]`, flattened across segments; empty
			// when ORS returned geometry but no steps (same nullable-summary spirit as
			// duration/distance above — a route can be drawable without turn-by-turn).
			steps: RouteStep[]
	  }
	| { status: 'not_found' }
	| { status: 'unavailable' }

export interface RouteQuery {
	profile: AssetTypeProfile
	from: { lat: number; lon: number }
	to: { lat: number; lon: number }
	avoidPolygons: ZoneGeometry[]
}

export interface RoutingProvider {
	route(query: RouteQuery): Promise<RouteResult>
}

const orsProfileByAssetProfile: Partial<Record<AssetTypeProfile, string>> = {
	pedestrian: 'foot-walking',
	vehicle: 'driving-car',
	heavy_vehicle: 'driving-hgv',
}

// nautical/aerial have no openrouteservice profile — road-graph routing makes no sense for
// them (straight-line alternative is a follow-up ticket, §5.4).
export function toOrsProfile(profile: AssetTypeProfile): string | null {
	return orsProfileByAssetProfile[profile] ?? null
}

// Whether an Operation's declared Périmètre lies inside the routing
// engine's actually-loaded extent (France-wide on the managed tier, whatever
// `scripts/prepare-offgrid-box.sh` cut on an off-grid box). A third, RouteResult-style
// `unavailable` rather than a plain boolean: no extent configured (RoutingProvider itself
// unconfigured, or no Périmètre declared yet) is not the same claim as "covered" — a false
// "covered" would let the App PC promise a route it can never compute. `covered: false` is
// the useful signal this ticket exists for: today an out-of-coverage Operation just gets a
// silent RouteResult `not_found`, indistinguishable from a genuinely unreachable point.
export const routingCoverageResultSchema = z.discriminatedUnion('status', [
	z.object({ status: z.literal('unavailable') }),
	z.object({ status: z.literal('ok'), covered: z.boolean() }),
])
export type RoutingCoverageResult = z.infer<typeof routingCoverageResultSchema>
