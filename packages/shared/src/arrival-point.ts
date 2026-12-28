// Which point of a recompute's batch produces the arrival.
// `points` holds one Asset Position point per reading of the batch, including
// older ones: a lot sent after a dead zone can cross the destination in its middle and
// leave it before its last reading. The earliest point inside the radius wins and dates
// the arrival. A point captured before the dispatch started says nothing about it (the
// crew was already there, or passed by before being sent) and is ignored.
import { haversineDistanceMeters } from '@faufil/domain'

export interface CapturedPoint {
	lat: number
	lon: number
	capturedAt: Date
}

export function firstPointWithinRadius<P extends CapturedPoint>(
	points: ReadonlyArray<P>,
	target: { lat: number; lon: number },
	radiusMeters: number,
	notBefore: Date,
): P | undefined {
	return points
		.filter((point) => point.capturedAt >= notBefore)
		.sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime())
		.find((point) => haversineDistanceMeters(point, target) <= radiusMeters)
}
