import notifyKit from 'react-native-notify-kit'

import { Platform } from 'react-native'

import { warnOnce } from '../warn-once'
import { HAS_CRITICAL_ALERTS_ENTITLEMENT } from './critical-entitlement'
import { syncCriticalFamilyChannel } from './critical-family-channel'
import type { CriticalAlertState } from './types'

const warn = warnOnce('notifications')

// iOS reports the Critical Alerts setting directly. Android needs both the system's
// "Do Not Disturb access" and a channel that bypasses it, repaired here if needed:
// the SOS one, the one that must ring.
// Never prompts, never throws.
export async function readCriticalAlertState(): Promise<CriticalAlertState> {
	try {
		if (Platform.OS === 'ios') {
			if (!HAS_CRITICAL_ALERTS_ENTITLEMENT) return 'unsupported'
			const { ios } = await notifyKit.getNotificationSettings()
			// notify-kit's IOSNotificationSetting: ENABLED = 1, DISABLED = 0, NOT_SUPPORTED = -1.
			if (ios.criticalAlert === 1) return 'granted'
			if (ios.criticalAlert === 0) return 'denied'
			return 'not-determined'
		}
		const { accessGranted, bypassDnd } = await syncCriticalFamilyChannel('sos')
		if (accessGranted === null) return 'unavailable'
		return accessGranted && bypassDnd ? 'granted' : 'denied'
	} catch (error) {
		warn('getCriticalAlertState unavailable', error)
		return 'unavailable'
	}
}
