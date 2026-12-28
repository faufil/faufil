import type { LaunchNotificationReader, NotificationData } from './types'

// The OS hands the launch notification over once (iOS clears it, Android removes the
// sticky event), and both the tab navigation and the Sortie en solo need it: one native read,
// given once to each. A reader coming back (a remount) starts a fresh read instead, so a
// button pressed once is never replayed as a second Check-in.
export function shareLaunchRead(read: () => Promise<NotificationData | undefined>) {
	let shared: Promise<NotificationData | undefined> | null = null
	const served = new Set<LaunchNotificationReader>()
	return (reader: LaunchNotificationReader) => {
		if (shared === null || served.has(reader)) {
			shared = read()
			served.clear()
		}
		served.add(reader)
		return shared
	}
}
