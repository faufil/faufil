import { type AlertNotificationContent, haversineDistanceMeters } from '@faufil/domain'

import type { NotifiableAlert } from '../responder-alert-notifications'

// What the poll read, as the content the push asks the server for: the relève and
// the push word the same Alerte the same way (notification-text.ts). The distance is from
// this phone's last reading; the expected time is the Sortie's Check-in deadline.
export interface PolledAlertFields extends NotifiableAlert {
	userName: string | null
	assetName: string
	openedAt: Date | string
	lastLat: number | null
	lastLon: number | null
	soloOutingId: string | null
}

export interface PolledAlertContext {
	language: string
	here: { lat: number; lon: number } | null
	checkInDueAt: Date | string | null
}

export function polledAlertContent(
	alert: PolledAlertFields,
	{ here, checkInDueAt }: PolledAlertContext,
): AlertNotificationContent {
	const escalatedAt = alert.escalatedAt ? new Date(alert.escalatedAt) : null
	const { lastLat: lat, lastLon: lon } = alert
	return {
		kind: 'alert',
		event: escalatedAt ? 'escalated' : 'raised',
		state: alert.state,
		cause: alert.cause,
		personName: alert.userName,
		assetName: alert.assetName,
		distanceMeters:
			here && lat !== null && lon !== null
				? Math.round(haversineDistanceMeters(here, { lat, lon }))
				: null,
		expectedAt:
			alert.cause === 'check_in_missed' && checkInDueAt
				? new Date(checkInDueAt).toISOString()
				: null,
		unhandledMinutes: escalatedAt
			? Math.round((escalatedAt.getTime() - new Date(alert.openedAt).getTime()) / 60_000)
			: null,
	}
}
