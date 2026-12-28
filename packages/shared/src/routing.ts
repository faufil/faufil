import type {
	OperationPerimeter,
	RouteQuery,
	RouteResult,
	RoutingCoverageResult,
	RoutingProvider,
	ZoneGeometry,
} from '@faufil/domain'
import {
	operationPerimeterSchema,
	routeGeometrySchema,
	serverConfig,
	slopeAdjustedDurationSeconds,
	toOrsProfile,
} from '@faufil/domain'

import { climbBetween, parseAmount, parseOrsSteps, splitElevation } from './ors-response'
import { type FetchLike, REQUEST_TIMEOUT_MS, defaultFetch, timedFetch } from './outbound-fetch'

// §5.4 — calls a self-hosted ORS instance (docker-compose's optional `ors` service) over
// HTTP. Never throws for a business-level outcome: any failure short of an unexpected bug
// collapses to `unavailable` (unreachable, misconfigured, server error, unparseable body),
// only ORS's own "no route" answer (HTTP 404) maps to `not_found`.
// The HTTP door is injectable (`FetchLike`): stubbing the global `fetch` with
// `vi.stubGlobal` proved unreliable under CI load, and a broken stub made the
// `unavailable` tests pass silently. Each call has a 10 s deadline.

export class OrsRoutingProvider implements RoutingProvider {
	constructor(
		private readonly baseUrl: string,
		private readonly fetchImpl: FetchLike = defaultFetch,
		readonly timeoutMs: number = REQUEST_TIMEOUT_MS,
	) {}

	async route(query: RouteQuery): Promise<RouteResult> {
		const orsProfile = toOrsProfile(query.profile)
		if (!orsProfile) return { status: 'unavailable' }

		let response: Response
		try {
			const url = `${this.baseUrl}/v2/directions/${orsProfile}/geojson`
			response = await timedFetch(this.fetchImpl, url, this.timeoutMs, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					coordinates: [
						[query.from.lon, query.from.lat],
						[query.to.lon, query.to.lat],
					],
					elevation: true,
					options:
						query.avoidPolygons.length > 0
							? { avoid_polygons: toAvoidPolygons(query.avoidPolygons) }
							: undefined,
				}),
			})
		} catch {
			return { status: 'unavailable' }
		}

		if (response.status === 404) return { status: 'not_found' }
		if (!response.ok) return { status: 'unavailable' }

		const body = (await response.json().catch(() => null)) as {
			features?: {
				geometry?: unknown
				properties?: {
					summary?: { duration?: unknown; distance?: unknown }
					segments?: { steps?: unknown[] }[]
				}
			}[]
		} | null
		const { geometry, elevations } = splitElevation(body?.features?.[0]?.geometry)
		const parsed = routeGeometrySchema.safeParse(geometry)
		if (!parsed.success) return { status: 'unavailable' }

		// ORS's own `properties.summary.duration`/`.distance` (seconds/meters).
		// Not schema-validated like the geometry above: an unexpected/missing summary
		// field is not a reason to discard an otherwise-valid route, it just means no
		// ETA/distance can be shown for it.
		// On foot, the slope of the whole route lengthens ORS's flat time.
		const durationSeconds = slopeAdjustedDurationSeconds(
			query.profile,
			parseAmount(body?.features?.[0]?.properties?.summary?.duration),
			climbBetween(elevations, 0, parsed.data.coordinates.length - 1),
		)
		const distanceMeters = parseAmount(body?.features?.[0]?.properties?.summary?.distance)

		// ORS returns steps grouped per routing segment; a point-to-point
		// dispatch has a single segment, but flatten defensively so a multi-segment
		// response (should ORS ever split one) still yields one ordered step list.
		// Not schema-validated like the geometry: a malformed/missing step is dropped
		// individually (see parseOrsSteps), never a reason to discard an otherwise-good
		// route — same tolerance the summary parse above already applies.
		const steps = (body?.features?.[0]?.properties?.segments ?? []).flatMap((segment) =>
			parseOrsSteps(segment?.steps),
		)

		return { status: 'ok', geometry: parsed.data, durationSeconds, distanceMeters, steps }
	}
}

export function toAvoidPolygons(
	polygons: ZoneGeometry[],
): ZoneGeometry | { type: 'MultiPolygon'; coordinates: ZoneGeometry['coordinates'][] } {
	const [first] = polygons
	if (polygons.length === 1 && first) return first
	return { type: 'MultiPolygon', coordinates: polygons.map((polygon) => polygon.coordinates) }
}

// No `ORS_BASE_URL` configured — the resolved implementation, not a scattered `if`
// elsewhere in the code (§5.4).
export const unavailableRoutingProvider: RoutingProvider = {
	async route(): Promise<RouteResult> {
		return { status: 'unavailable' }
	},
}

// Resolved once at module load from env, same idiom as `packages/db/src/email.ts`'s
// transporter / `packages/realtime/src/mqtt-client.ts`'s connection — no manual switch at
// any call site.
const orsConfig = serverConfig().ors
export const routingProvider: RoutingProvider = orsConfig.baseUrl
	? new OrsRoutingProvider(orsConfig.baseUrl)
	: unavailableRoutingProvider

// The geographic extent the configured `routingProvider` can actually
// route within, declared by whoever prepared it: `west,south,east,north` (same flat order
// as `OperationPerimeter`'s own fields). The managed tier sets this to France's bbox
// alongside `ORS_BASE_URL` (see `infra/k8s/configmap.yaml`); an off-grid box's operator
// sets it to whatever bbox they fed `scripts/prepare-offgrid-box.sh`. Unset — the dev
// default, an `ors` Compose profile freshly enabled with no extent declared — degrades to
// `unavailable` in `checkRoutingCoverage` below, same idiom as `routingProvider` itself
// when `ORS_BASE_URL` is unset: no caller needs to distinguish "engine missing" from
// "extent unknown", both mean "can't promise anything about routing here".
//
// Declared, not verified: ORS exposes no endpoint that reports its own loaded extent, so
// this is a second, unenforced copy of whatever bbox actually produced the `.osm.pbf` ORS
// is serving — see docs/deploy/off-grid-box-prep.md §6. Left to drift (a re-run of
// prepare-offgrid-box.sh on a wider Périmètre without updating this var), it answers
// `covered: true/false` confidently but wrongly — worse than the silent `not_found` this
// ticket exists to replace, since a wrong "covered" reads as trustworthy.
function parseOrsCoverageExtent(raw: string | undefined): OperationPerimeter | null {
	if (!raw) return null
	const [west, south, east, north] = raw.split(',').map(Number)
	const parsed = operationPerimeterSchema.safeParse({ west, south, east, north })
	return parsed.success ? parsed.data : null
}

export const orsCoverageExtent: OperationPerimeter | null = parseOrsCoverageExtent(
	orsConfig.coverageExtent,
)

// Pure — exported separately from the env-resolved `orsCoverageExtent` above so the
// arbitration itself is testable without stubbing `process.env` (same split as
// `resolveAssignmentHeld`/its own persisted-state wrapper elsewhere in this codebase).
// A Périmètre entirely within the extent (bounds inclusive — touching the edge is still
// covered) is `covered: true`; partial overlap is `covered: false`, same as "not fully
// safe to promise a route across this Operation".
export function checkRoutingCoverage(
	perimeter: OperationPerimeter | null,
	extent: OperationPerimeter | null,
): RoutingCoverageResult {
	if (!extent || !perimeter) return { status: 'unavailable' }
	const covered =
		perimeter.west >= extent.west &&
		perimeter.east <= extent.east &&
		perimeter.south >= extent.south &&
		perimeter.north <= extent.north
	return { status: 'ok', covered }
}
