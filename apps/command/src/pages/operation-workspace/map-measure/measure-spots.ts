import type { LabelObstacle } from '@/lib/asset-label-layout'
import { computeRouteMidpoint } from '@/lib/route-visualization'

import type { BetweenLink } from './between-assets-model'
import type { MeasureLeg } from './measure-model'

// Where « Mesurer » writes a value on the map (a leg, a Moyen toward its nearest): a Moyen's
// or a POI's name that would cover it is moved, or hidden (use-marker-layout.ts).

export type MeasureSpot = { lon: number; lat: number }
export const NO_SPOTS: readonly MeasureSpot[] = []

// A value's box, about « 1 h 36 » or « 12,8 km » in `text-xs` with its edge.
const SPOT_BOX = { width: 64, height: 22 }

export function legSpots(legs: readonly MeasureLeg[]): MeasureSpot[] {
	return legs.flatMap((leg) => {
		const mid = computeRouteMidpoint(leg.coordinates)
		return mid ? [{ lon: mid[0], lat: mid[1] }] : []
	})
}

export function linkSpots(links: readonly BetweenLink[]): MeasureSpot[] {
	return links.map(({ from, to }) => ({
		lon: (from.lon + to.lon) / 2,
		lat: (from.lat + to.lat) / 2,
	}))
}

/** The same key while the values stay put: the names are placed again only when one moves. */
export function spotsKey(spots: readonly MeasureSpot[]): string {
	return spots.map(({ lon, lat }) => `${lon.toFixed(5)},${lat.toFixed(5)}`).join(';')
}

// A marker without a name shown: a name placed over it would hide it (`MARKER_BADGE_RADIUS_PX`).
export function markerDot(x: number, y: number): LabelObstacle {
	return { x, y, width: 24, height: 24 }
}

/** The next leg's value while aiming: halfway from the last point to the middle of the map. */
export function aimSpot(from: MeasureSpot, center: { lng: number; lat: number }): MeasureSpot[] {
	return [{ lon: (from.lon + center.lng) / 2, lat: (from.lat + center.lat) / 2 }]
}

export function spotObstacles(
	spots: readonly MeasureSpot[],
	project: (spot: MeasureSpot) => { x: number; y: number },
): LabelObstacle[] {
	return spots.map((spot) => ({ ...project(spot), ...SPOT_BOX }))
}
