// The planned legs of the crew's own Tournée on the map: by their path, or a straight
// line where ORS found none. A leg not computed yet is not drawn. The trip in progress is the
// existing route trace (`useMyRoute`), drawn above this one.
// A trip in progress without a path (projected without network, tour-projection.ts) has no
// route trace; its straight line is drawn here, dotted grey like any leg without a path.
import type { RouteGeometry, TourLeg } from '@faufil/domain'

import type { TourItem } from './tour-view'

export type TourTraceKind = 'route' | 'noPath'
export type TourTrace = GeoJSON.FeatureCollection<GeoJSON.LineString, { kind: TourTraceKind }>

type Point = { lat: number; lon: number }

interface Args {
	items: readonly TourItem[]
	legs: readonly TourLeg[] | null
	// Where each POI stands, by id: a leg without a path is drawn between two of them.
	points: ReadonlyMap<string, Point>
	// Where a first leg starts when no POI is in progress.
	from: { lat: number; lon: number } | null
	// While navigating, only the leg after the trip in progress stays.
	navigationMode: boolean
	// The straight line of the trip in progress, when it has no path.
	trip?: RouteGeometry | null
}

const toCoordinates = (point: Point): [number, number] => [point.lon, point.lat]

function feature(kind: TourTraceKind, coordinates: [number, number][]) {
	return {
		type: 'Feature' as const,
		properties: { kind },
		geometry: { type: 'LineString' as const, coordinates },
	}
}

export function buildTourTraceGeoJSON(args: Args): TourTrace {
	const { items, legs, points, from, navigationMode, trip } = args
	const legByPoi = new Map((legs ?? []).map((leg) => [leg.poiId, leg] as const))
	const pointOf = (item: TourItem | undefined) => (item?.poiId && points.get(item.poiId)) || null
	const head = items.find((item) => item.stopId === null)
	let previous: Point | null = head ? pointOf(head) : from
	const features: TourTrace['features'] = trip ? [feature('noPath', trip.coordinates)] : []
	const planned = items.filter((item) => item.stopId !== null)
	for (const item of navigationMode ? planned.slice(0, 1) : planned) {
		const leg = item.poiId ? legByPoi.get(item.poiId) : undefined
		const point = pointOf(item)
		if (leg?.status === 'ok' && leg.geometry) {
			features.push(feature('route', leg.geometry.coordinates))
		} else if (leg?.status === 'unreachable' && previous && point) {
			features.push(feature('noPath', [toCoordinates(previous), toCoordinates(point)]))
		}
		previous = point ?? previous
	}
	return { type: 'FeatureCollection', features }
}
