import type { AlertCause, LogEntryLevel } from '@faufil/domain'

// The per-cause rung of `ALERT_RAISED`: an SOS is Severe (5), a doubt
// alert (a missed Check-in, a lost signal, no movement) is Critical (4), a low battery is
// information worth monitoring (3). The caller passes it as `logSystemEvent`'s `level`.
export const ALERT_RAISED_LEVEL_BY_CAUSE: Record<AlertCause, LogEntryLevel> = {
	sos: '5',
	check_in_missed: '4',
	signal_lost: '4',
	battery_low: '3',
	no_movement: '4',
}
