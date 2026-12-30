// Beacon events in the diagnostic log. Never a Bluetooth address nor a key.
import { logDiagnosticEvent } from '../diagnostic-log'

// Native Bluetooth errors can carry the beacon's address (a MAC on Android, a UUID on iOS).
export function scrubAddresses(message: string): string {
	return message
		.replace(/\b([0-9A-F]{2}:){5}[0-9A-F]{2}\b/gi, '<beacon>')
		.replace(/\b[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}\b/gi, '<beacon>')
}

export function logBeacon(message: string) {
	logDiagnosticEvent('info', `[beacon] ${message}`)
}

export function logBeaconError(error: unknown) {
	logDiagnosticEvent('warn', `[beacon] ${scrubAddresses(String(error))}`)
}
