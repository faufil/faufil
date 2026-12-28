import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Linking } from 'react-native'

import {
	type CriticalAlertState,
	type NotificationPermissionStatus,
	getNotificationPermissionStatus,
	requestNotificationPermission,
} from '../lib/notifications'
import { useAppStateActive } from './useAppStateActive'
import { type PermissionAction, useCriticalAlertAction } from './useCriticalAlertAction'

// What the Alertes tab may say about this phone's ringing. `rings` only when both
// grants are known to be there; `muted` (with the gesture that fixes it, if the build can
// offer one) when either is known to be missing; null while anything is still unknown, so
// the screen never says the phone rings without knowing it.
export type AlertRinger = { kind: 'rings' } | { kind: 'muted'; action: PermissionAction | null }

export function resolveAlertRinger(
	critical: CriticalAlertState | null,
	criticalAction: PermissionAction | null,
	notifications: NotificationPermissionStatus | null,
	notificationsAction: PermissionAction | null,
): AlertRinger | null {
	if (critical === null || critical === 'unavailable') return null
	if (critical !== 'granted') return { kind: 'muted', action: criticalAction }
	if (notifications === null) return null
	if (notifications === 'granted') return { kind: 'rings' }
	return { kind: 'muted', action: notificationsAction }
}

export function useAlertRinger(): AlertRinger | null {
	const { t } = useTranslation()
	const critical = useCriticalAlertAction()
	const [notifications, setNotifications] = useState<NotificationPermissionStatus | null>(null)
	const active = useAppStateActive()
	const refresh = useCallback(() => {
		void getNotificationPermissionStatus().then(setNotifications)
	}, [])
	// biome-ignore lint/correctness/useExhaustiveDependencies: `active` is the re-read trigger
	useEffect(refresh, [refresh, active])

	const notificationsAction: PermissionAction = {
		label: t('field.alerts.ringerAllow'),
		run: () =>
			notifications === 'not-determined'
				? requestNotificationPermission().then(refresh)
				: Linking.openSettings(),
	}
	return resolveAlertRinger(critical.state, critical.action, notifications, notificationsAction)
}
