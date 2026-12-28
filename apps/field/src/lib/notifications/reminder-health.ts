import notifyKit, { AndroidNotificationSetting } from 'react-native-notify-kit'

import { Platform } from 'react-native'

import { notificationProvider } from '.'
import { logDiagnosticEvent } from '../diagnostic-log'

// Can this phone ring a Sortie en solo's reminders, and traces of why not.

export interface ReminderPermissions {
	notificationsDenied: boolean
	// Android 14+ leaves « Alarmes et rappels » off by default: triggers are then refused or
	// held back.
	exactAlarmMissing: boolean
}

// Reads both. Asks for the notification permission while undecided only on a user's gesture
// (`ask`): otherwise the request waits for the explanation screen.
export async function checkReminderPermissions(ask: boolean): Promise<ReminderPermissions> {
	try {
		let status = await notificationProvider.getPermissionStatus()
		if (ask && status === 'not-determined') {
			await notificationProvider.requestPermission()
			status = await notificationProvider.getPermissionStatus()
		}
		let exactAlarmMissing = false
		if (Platform.OS === 'android') {
			const { android } = await notifyKit.getNotificationSettings()
			exactAlarmMissing = android.alarm === AndroidNotificationSetting.DISABLED
		}
		return { notificationsDenied: status === 'denied', exactAlarmMissing }
	} catch (error) {
		logDiagnosticEvent('warn', `[solo-outing] permission check failed: ${String(error)}`)
		return { notificationsDenied: false, exactAlarmMissing: false }
	}
}

export async function openExactAlarmSettings(): Promise<void> {
	try {
		await notifyKit.openAlarmPermissionSettings()
	} catch (error) {
		logDiagnosticEvent('warn', `[solo-outing] alarm settings unavailable: ${String(error)}`)
	}
}

// Takes a shown notification off the screen without touching the pending trigger of that id.
export async function dismissDisplayed(ids: readonly string[]): Promise<void> {
	try {
		await Promise.all(ids.map((id) => notifyKit.cancelDisplayedNotification(id)))
	} catch (error) {
		logDiagnosticEvent('warn', `[solo-outing] dismiss failed: ${String(error)}`)
	}
}

export async function logPendingTriggers(context: string): Promise<void> {
	try {
		const ids = await notifyKit.getTriggerNotificationIds()
		const solo = ids.filter((id) => id.startsWith('solo-'))
		logDiagnosticEvent('info', `[solo-outing] ${context}: ${solo.length} pending trigger(s)`)
	} catch (error) {
		logDiagnosticEvent('warn', `[solo-outing] ${context}: triggers unreadable: ${String(error)}`)
	}
}
