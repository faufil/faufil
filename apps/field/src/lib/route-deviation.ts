// Off the route without network (screen 10 of
// docs/design-refs/2634-tournee-mobile/). Online, the server recalculates a route the Moyen
// strays from (past `ROUTE_DEVIATION_METERS`). Without network nothing can: the
// phone says how far the route is, draws a dashed line to its nearest point, and hides the
// instructions and the time, both wrong until the crew is back on the route.
import {
	ROUTE_DEVIATION_METERS,
	type RouteGeometry,
	projectPositionOntoRoute,
} from '@faufil/domain'

export interface RouteDeviation {
	distanceMeters: number
	// From the position to the nearest point of the route, for the dashed line.
	line: GeoJSON.FeatureCollection<GeoJSON.LineString>
}

interface Args {
	geometry: RouteGeometry | null | undefined
	position: { lat: number; lon: number } | null | undefined
	offline: boolean
	// Already off the route: it takes coming back well inside the threshold to be on it again,
	// so GPS jitter around the threshold neither flickers the banner nor repeats the announcement.
	wasOff?: boolean
}

const BACK_ON_ROUTE_MARGIN_METERS = 25

export function findRouteDeviation({
	geometry,
	position,
	offline,
	wasOff,
}: Args): RouteDeviation | null {
	if (!offline || !geometry || !position || geometry.coordinates.length < 2) return null
	const { point, distanceToRouteMeters } = projectPositionOntoRoute(geometry, position)
	const threshold = ROUTE_DEVIATION_METERS - (wasOff ? BACK_ON_ROUTE_MARGIN_METERS : 0)
	if (distanceToRouteMeters <= threshold) return null
	return {
		distanceMeters: distanceToRouteMeters,
		line: {
			type: 'FeatureCollection',
			features: [
				{
					type: 'Feature',
					properties: {},
					geometry: { type: 'LineString', coordinates: [[position.lon, position.lat], point] },
				},
			],
		},
	}
}

export const NO_DEVIATION_LINE: GeoJSON.FeatureCollection<GeoJSON.LineString> = {
	type: 'FeatureCollection',
	features: [],
}
