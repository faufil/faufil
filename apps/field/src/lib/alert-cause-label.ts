import type { AlertCause } from '@faufil/domain'

const CAUSE_KEYS = {
	sos: 'causeSos',
	check_in_missed: 'causeCheckInMissed',
	signal_lost: 'causeSignalLost',
	battery_low: 'causeBatteryLow',
	no_movement: 'causeNoMovement',
} as const

// The i18n key of a cause's short label, shared by the screen and its notification.
export function alertCauseLabelKey(
	cause: AlertCause,
): `field.alerts.${(typeof CAUSE_KEYS)[AlertCause]}` {
	return `field.alerts.${CAUSE_KEYS[cause]}`
}
