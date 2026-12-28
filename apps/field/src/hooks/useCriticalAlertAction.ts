import { useTranslation } from 'react-i18next'
import { Linking, Platform } from 'react-native'

import type { CriticalAlertState } from '../lib/notifications'
import { requestCriticalAlertPermission } from '../lib/notifications'
import { useCriticalAlertState } from './useCriticalAlertState'

const DND_ACCESS_INTENT = 'android.settings.NOTIFICATION_POLICY_ACCESS_SETTINGS'

// A gesture that asks for a permission, or opens the screen where it is given.
export interface PermissionAction {
	label: string
	run: () => Promise<unknown>
}

// Shared by the Profile card and the Alertes tab: the one gesture
// that lets urgent notifications ring through silent mode. The iOS Critical Alerts prompt
// (asked once), its settings screen after a refusal, or Android's Do Not Disturb access
// screen, which has no runtime prompt. None once granted, or where the build cannot ask.
export function useCriticalAlertAction(): {
	state: CriticalAlertState | null
	action: PermissionAction | null
} {
	const { t } = useTranslation()
	const { state, refresh } = useCriticalAlertState()
	if (state === null || state === 'granted' || state === 'unsupported' || state === 'unavailable')
		return { state, action: null }
	if (Platform.OS !== 'ios') {
		return {
			state,
			action: {
				label: t('field.profile.criticalAllowDnd'),
				run: () => Linking.sendIntent(DND_ACCESS_INTENT).catch(() => Linking.openSettings()),
			},
		}
	}
	return {
		state,
		action:
			state === 'not-determined'
				? {
						label: t('field.profile.criticalAllow'),
						run: () => requestCriticalAlertPermission().then(refresh),
					}
				: {
						label: t('field.profile.notificationsOpenSettings'),
						run: () => Linking.openSettings(),
					},
	}
}
