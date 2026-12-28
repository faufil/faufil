import {
	type AssetStatusCode,
	type AssetTypeProfile,
	type GhostInput,
	type GhostPoint,
	type ReachableAreaResult,
	estimateGhostPoint,
	isPositionEstimable,
	reachableAreaCircleRadiusMeters,
	reachableAreaPolygon,
} from '@faufil/domain'

import type { ActivePoiAssignmentInput, PoiAssignmentRouteInput } from './operation-map-geometry'

// Which Moyens get a Position estimée on the App Coordination map, and what is
// drawn for each: the point fantôme, the zone théorique, the dotted line between the last
// position and the point. Display only: nothing here feeds the marker, the Trace, the
// distance or the arrival time of the Moyen.

type LastPosition = GhostInput['last']

export interface EstimateAssetInput {
	assetId: string
	profile: AssetTypeProfile | undefined
	statusCode: AssetStatusCode | null | undefined
	// Realtime events may carry the capture date as a string.
	position: (Omit<LastPosition, 'lastCapturedAt'> & { lastCapturedAt: Date | string }) | undefined
}

export interface EstimateCandidate {
	assetId: string
	last: LastPosition
	route: GhostInput['route']
	// Its Dépêche is already on site: it stays there, no point fantôme.
	arrived: boolean
}

// The `ok` route of each Moyen's active Dépêche, and the Moyens already arrived.
function dispatchByAsset(
	assignments: readonly ActivePoiAssignmentInput[],
	routes: readonly PoiAssignmentRouteInput[],
) {
	const routeByAssignment = new Map(routes.map((route) => [route.poiAssignmentId, route]))
	const routeByAssetId = new Map<string, GhostInput['route']>()
	const arrivedAssetIds = new Set<string>()
	for (const assignment of assignments) {
		if (assignment.arrivedAt != null) {
			arrivedAssetIds.add(assignment.assetId)
			continue
		}
		const route = routeByAssignment.get(assignment.id)
		if (route?.status !== 'ok' || !route.geometry) continue
		const { geometry, distanceMeters, durationSeconds } = route
		routeByAssetId.set(assignment.assetId, { geometry, distanceMeters, durationSeconds })
	}
	return { routeByAssetId, arrivedAssetIds }
}

// Stale but not too old, not in Pause nor Hors service.
export function selectEstimateCandidates(
	assets: readonly EstimateAssetInput[],
	assignments: readonly ActivePoiAssignmentInput[],
	routes: readonly PoiAssignmentRouteInput[],
	now: Date,
	// The owning Organisation's durations; the defaults until they are known.
	maxMinutesByProfile?: Record<AssetTypeProfile, number>,
): EstimateCandidate[] {
	const { routeByAssetId, arrivedAssetIds } = dispatchByAsset(assignments, routes)
	const candidates: EstimateCandidate[] = []
	for (const { assetId, profile, statusCode, position } of assets) {
		if (!position || !profile) continue
		const lastCapturedAt = new Date(position.lastCapturedAt)
		const estimable = { lastCapturedAt, profile, statusCode: statusCode ?? null, now }
		if (!isPositionEstimable({ ...estimable, maxMinutesByProfile })) continue
		candidates.push({
			assetId,
			last: { ...position, lastCapturedAt },
			route: routeByAssetId.get(assetId) ?? null,
			arrived: arrivedAssetIds.has(assetId),
		})
	}
	return candidates
}

export interface EstimateFocus {
	hovered: boolean
	selected: boolean
	alarmed: boolean
}

// A Moyen that follows a route has a zone only in Alerte; the others on hover
// and selection too.
export function isZoneShown(candidate: EstimateCandidate, focus: EstimateFocus): boolean {
	if (focus.alarmed) return true
	return candidate.route === null && (focus.hovered || focus.selected)
}

// The zone is asked for when it can be shown, or when the point fantôme needs its edge.
export function needsReachableArea(candidate: EstimateCandidate, alarmed: boolean): boolean {
	return candidate.route === null || alarmed
}

// The server's circle is last speed × age at the time of the request; redrawn
// here at the current age, so it grows with the point fantôme between two requests.
function currentArea(area: ReachableAreaResult | null, last: LastPosition, now: Date) {
	if (area?.status !== 'circle') return area
	const ageMs = now.getTime() - last.lastCapturedAt.getTime()
	const radiusMeters = reachableAreaCircleRadiusMeters(last.speed, ageMs)
	return radiusMeters === null ? area : { ...area, radiusMeters }
}

export interface EstimatedGhost extends GhostPoint {
	assetId: string
	lastCapturedAt: Date
	faded: boolean
}

export interface PositionEstimateDrawing {
	ghosts: EstimatedGhost[]
	zones: GeoJSON.FeatureCollection
	lines: GeoJSON.FeatureCollection
}

function dottedLine(last: LastPosition, ghost: GhostPoint, properties: GeoJSON.GeoJsonProperties) {
	return {
		type: 'Feature' as const,
		geometry: {
			type: 'LineString' as const,
			coordinates: [
				[last.lon, last.lat],
				[ghost.lon, ghost.lat],
			],
		},
		properties,
	}
}

export function buildPositionEstimateDrawing(params: {
	candidates: readonly EstimateCandidate[]
	areaByAsset: ReadonlyMap<string, ReachableAreaResult>
	averageSpeedByAsset: ReadonlyMap<string, number | null>
	colorByAsset: ReadonlyMap<string, string>
	shownZoneAssetIds: ReadonlySet<string>
	// Faded with their Moyen (filter, another one selected).
	fadedAssetIds: ReadonlySet<string>
	now: Date
}): PositionEstimateDrawing {
	const ghosts: EstimatedGhost[] = []
	const zones: GeoJSON.Feature[] = []
	const lines: GeoJSON.Feature[] = []
	for (const candidate of params.candidates) {
		const { assetId, last } = candidate
		const area = currentArea(params.areaByAsset.get(assetId) ?? null, last, params.now)
		const properties = {
			assetId,
			color: params.colorByAsset.get(assetId),
			faded: params.fadedAssetIds.has(assetId),
		}
		const ghost =
			!candidate.arrived &&
			estimateGhostPoint({
				last,
				route: candidate.route,
				averageSpeedMps: params.averageSpeedByAsset.get(assetId) ?? null,
				area,
				now: params.now,
			})
		if (ghost) {
			ghosts.push({
				...ghost,
				assetId,
				lastCapturedAt: last.lastCapturedAt,
				faded: properties.faded,
			})
			if (!ghost.onRoute) lines.push(dottedLine(last, ghost, properties))
		}
		const polygon =
			area && params.shownZoneAssetIds.has(assetId) && reachableAreaPolygon(area, last)
		if (polygon) zones.push({ type: 'Feature', geometry: polygon, properties })
	}
	return {
		ghosts,
		zones: { type: 'FeatureCollection', features: zones },
		lines: { type: 'FeatureCollection', features: lines },
	}
}
