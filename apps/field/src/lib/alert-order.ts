import { type AlertCause, type AlertState, haversineDistanceMeters } from '@faufil/domain'

import { type AlertSeverity, alertSeverity, hasPosition, toDate } from './alert-view'

const SEVERITY_RANK: Record<AlertSeverity, number> = { distress: 0, doubt: 1, info: 2 }
const timeMs = (value: Date | string | null) => toDate(value)?.getTime() ?? 0

// The Alertes in progress, SOS, then doubt, then information; in each group the
// open ones before those taken in charge, then the newest first.
export function sortAlerts<
	T extends { cause: AlertCause; state: AlertState; openedAt: Date | string },
>(alerts: readonly T[]): T[] {
	return [...alerts].sort(
		(a, b) =>
			SEVERITY_RANK[alertSeverity(a.cause)] - SEVERITY_RANK[alertSeverity(b.cause)] ||
			Number(a.state !== 'open') - Number(b.state !== 'open') ||
			timeMs(b.openedAt) - timeMs(a.openedAt),
	)
}

// « Terminées récemment », the most recently closed first, so the ages read in order.
export function sortClosedAlerts<T extends { closedAt: Date | string | null }>(
	alerts: readonly T[],
): T[] {
	return [...alerts].sort((a, b) => timeMs(b.closedAt) - timeMs(a.closedAt))
}

// « à 1,2 km de vous », as the crow flies. Null when either position is unknown,
// never a « 0 m » made up from a missing one.
export function distanceFromMe(
	me: { lat: number; lon: number } | null,
	alert: { lastLat: number | null; lastLon: number | null },
): number | null {
	if (me === null || !hasPosition(alert)) return null
	return haversineDistanceMeters(me, { lat: alert.lastLat, lon: alert.lastLon })
}
