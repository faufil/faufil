// The last known position of an Alerte, as written into its Journal entry.
import type { Alert } from '@faufil/domain'

import { formatJournalTime } from './journal-time'

// `writtenAt` is when the Journal entry is written: the capture time carries its
// date only when it falls on another day.
export function formatPosition(alert: Alert, writtenAt: Date = new Date()): string {
	if (alert.lastLat === null || alert.lastLon === null) return 'dernière position inconnue'
	const captured = alert.lastCapturedAt
		? ` (relevée à ${formatJournalTime(alert.lastCapturedAt, writtenAt)})`
		: ''
	const battery = alert.lastBatteryLevel !== null ? `, batterie ${alert.lastBatteryLevel} %` : ''
	return `dernière position ${alert.lastLat.toFixed(5)}, ${alert.lastLon.toFixed(5)}${captured}${battery}`
}
