import type { AlertCause, AlertState } from '@faufil/domain'

// What the Responsable's Alertes screen shows, kept pure so the rules that
// matter at a glance are provable without a device.

// The SOS (distress), a doubt alert and an information must read differently at first
// glance: the same three rungs as `ALERT_RAISED`.
export type AlertSeverity = 'distress' | 'doubt' | 'info'

export function alertSeverity(cause: AlertCause): AlertSeverity {
	switch (cause) {
		case 'sos':
			return 'distress'
		case 'check_in_missed':
		case 'signal_lost':
		case 'no_movement':
			return 'doubt'
		case 'battery_low':
			return 'info'
	}
}

export interface AlertRow {
	id: string
	state: AlertState
}

// An Alerte counts (tab badge, « en cours ») until it is closed.
export function activeAlertCount(alerts: readonly AlertRow[] | undefined): number {
	return (alerts ?? []).filter((alert) => alert.state !== 'closed').length
}

// tRPC has no data transformer here: a date arrives as an ISO string whatever the server's
// output schema says.
export function toDate(value: Date | string | null): Date | null {
	return value === null ? null : new Date(value)
}

export function hasPosition(alert: {
	lastLat: number | null
	lastLon: number | null
}): alert is { lastLat: number; lastLon: number } {
	return alert.lastLat !== null && alert.lastLon !== null
}
