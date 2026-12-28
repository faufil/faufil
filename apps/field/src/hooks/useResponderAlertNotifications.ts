import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState } from 'react-native'

import type { LocationReading } from '../lib/location/types'
import { shouldSuppressNotification } from '../lib/notification-suppression'
import { ensureFamilyNotificationChannels } from '../lib/notifications'
import {
	ringForPolledAlert,
	showPolledAlertFollowUp,
} from '../lib/notifications/polled-alert-notifications'
import { notificationKeySeenBefore } from '../lib/notifications/shown-notification-keys'
import {
	alertNotificationId,
	createAlertNotificationTracker,
} from '../lib/responder-alert-notifications'
import type { MainTabParamList } from '../navigation'
import { useFieldSession } from './useFieldSession'
import type { ResponderAlert } from './useResponderAlerts'
import type { ResponderSoloOuting } from './useResponderSoloOutings'

interface Props {
	alerts: readonly ResponderAlert[]
	activeTab: keyof MainTabParamList
	// For « à 1,2 km de vous » and « attendu à 14:25 », as the push says it.
	lastReading?: LocationReading | null
	soloOutings?: readonly ResponderSoloOuting[]
}

// Rings the phone of a Responsable d'alerte for an Alerte seen by the
// poll of `alert.listForResponder` (useResponderAlerts), without waiting for the push. Mounted
// once, in MainTabs: the Alertes screen reads the same query and must not notify twice.
export function useResponderAlertNotifications(props: Props) {
	const { alerts, activeTab } = props
	const { t, i18n } = useTranslation()
	const { session } = useFieldSession()
	const selfUserId = session?.user.id

	// Read at fire time, like useMessageNotifications: a tab switch alone must not re-diff.
	const activeTabRef = useRef(activeTab)
	activeTabRef.current = activeTab
	const contextRef = useRef(props) // a new reading alone must not re-diff either
	contextRef.current = props
	const trackerRef = useRef(createAlertNotificationTracker())

	useEffect(() => {
		void ensureFamilyNotificationChannels(t)
	}, [t])

	useEffect(() => {
		// Before the session is read, the caller's own Alerte can't be told apart: wait.
		if (selfUserId === undefined) return
		for (const alert of trackerRef.current.toSettle(alerts)) void showPolledAlertFollowUp(alert, t)
		for (const alert of trackerRef.current.toNotify(alerts, selfUserId)) {
			const id = alertNotificationId(alert)
			// The push may have rung for it already.
			if (notificationKeySeenBefore(id)) continue
			const appActive = AppState.currentState === 'active'
			if (shouldSuppressNotification(activeTabRef.current, 'Alerts', appActive)) continue
			const { lastReading = null, soloOutings = [] } = contextRef.current
			const outing = soloOutings.find((candidate) => candidate.id === alert.soloOutingId)
			ringForPolledAlert(alert, t, {
				language: i18n.language,
				here: lastReading,
				checkInDueAt: outing?.nextCheckInDueAt ?? null,
			})
		}
	}, [alerts, selfUserId, t, i18n.language])
}
