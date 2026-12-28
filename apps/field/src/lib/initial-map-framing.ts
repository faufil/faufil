import {
	type GeoPoint,
	type MapFraming,
	type OperationPerimeter,
	computeMapFraming,
	perimeterToMapFraming,
} from '@faufil/domain'

// MapScreen's own `resolveCameraStop` already prefers this device's
// last known position over everything else (checked directly there, not this
// function's concern); this covers what comes after, in priority order: the
// Opération's declared Périmètre, then the extent of its positioned Moyens/POI
// (computeMapFraming). Replaces the old "leave the Camera's stop
// empty" fallback for that case, which MapLibre resolved to its own hardcoded
// (0, 0) world view — the audit's own "planète entière" complaint. 'none' only
// when both are empty; MapScreen shows an explicit acquisition state for that
// case instead of ever mounting a map with nothing real to frame on.
export function resolveOperationMapFraming(input: {
	perimeter: OperationPerimeter | null | undefined
	points: Array<GeoPoint>
}): MapFraming {
	if (input.perimeter) return perimeterToMapFraming(input.perimeter)
	return computeMapFraming(input.points)
}
