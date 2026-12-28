import { type GeoPoint, type OperationPerimeter, computeMapFraming } from '@faufil/domain'

import type { LastViewedFraming } from '@/lib/map-preferences'

// The map's initial camera, in priority order (stopping at the first
// available): the Opération's own Périmètre, then the emprise of its
// positioned Moyens/POI (computeMapFraming), then this device's
// last-viewed framing for this Opération (map-preferences.ts, whose
// LastViewedFraming type this reuses rather than redeclaring the same shape),
// and only failing all three does the caller fall back to its own fixed
// default — which it must NOT write into the URL (a shared link would
// otherwise freeze a meaningless camera position for whoever opens it,
// as the acceptance criteria require).
export type InitialMapFraming =
	| { kind: 'bounds'; sw: GeoPoint; ne: GeoPoint }
	| { kind: 'point'; center: GeoPoint; zoom: number }
	| { kind: 'none' }

// Same zoom already used by computeMapFraming's 'point' case (a single Moyen/POI) and
// every "Localiser" flow in this file — not a new convention.
const DATA_FRAMING_POINT_ZOOM = 14

export function resolveInitialMapFraming(input: {
	perimeter: OperationPerimeter | null | undefined
	points: Array<GeoPoint>
	lastViewed: LastViewedFraming | null
}): InitialMapFraming {
	if (input.perimeter) {
		return {
			kind: 'bounds',
			sw: { lat: input.perimeter.south, lon: input.perimeter.west },
			ne: { lat: input.perimeter.north, lon: input.perimeter.east },
		}
	}

	const dataFraming = computeMapFraming(input.points)
	if (dataFraming.kind === 'bounds') {
		return { kind: 'bounds', sw: dataFraming.sw, ne: dataFraming.ne }
	}
	if (dataFraming.kind === 'point') {
		return { kind: 'point', center: dataFraming.center, zoom: DATA_FRAMING_POINT_ZOOM }
	}

	if (input.lastViewed) {
		return {
			kind: 'point',
			center: { lat: input.lastViewed.lat, lon: input.lastViewed.lon },
			zoom: input.lastViewed.zoom,
		}
	}

	return { kind: 'none' }
}
