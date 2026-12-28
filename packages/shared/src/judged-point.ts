// A point of the Moyen's trail, with the reading it was judged at. While
// the crew is dispersed, the centre can stand where nobody is: the arrival judges the person's
// own reading, and the centre does not count. Both left out: a crew of one, the point itself.
import { type CapturedPoint, firstPointWithinRadius } from './arrival-point'

export interface JudgedPoint extends CapturedPoint {
	reading?: CapturedPoint
	dispersed?: boolean
}

export function arrivalPointOf(point: JudgedPoint): CapturedPoint {
	return point.dispersed && point.reading ? point.reading : point
}

// `firstPointWithinRadius` on what the arrival judges of each point.
export function firstArrivalPoint(
	points: ReadonlyArray<JudgedPoint>,
	target: { lat: number; lon: number },
	radiusMeters: number,
	notBefore: Date,
): CapturedPoint | undefined {
	return firstPointWithinRadius(points.map(arrivalPointOf), target, radiusMeters, notBefore)
}
