import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState } from 'react-native'

import { notificationKeySeenBefore } from '../lib/notifications/shown-notification-keys'
import { displaySosLiftedNotification } from '../lib/notifications/sos-lifted-notification'
import { sosLiftedKeyFor } from '../lib/sos-lifted'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'
import { useFieldSession } from './useFieldSession'

export interface SosLiftedNoticeApi {
	shown: boolean
	dismiss: () => void
}

// The coordination lifted the person's SOS: the SOS banner's place says so. The live
// stream only runs with the app on screen, so a closed or backgrounded app hears it from the
// push (`SOS_LIFTED`); the notification below is for the moment the app leaves the screen
// as the event lands. Both record the same key, so the phone rings once.
export function useSosLiftedNotice(): SosLiftedNoticeApi {
	const { t } = useTranslation()
	const { session } = useFieldSession()
	const userId = session?.user.id
	const [shown, setShown] = useState(false)

	useFieldRealtimeEvent((event) => {
		if (event.type !== 'alert.changed') return
		const key = sosLiftedKeyFor(event.alert, userId)
		if (!key) return
		const seen = notificationKeySeenBefore(key)
		if (AppState.currentState === 'active') {
			setShown(true)
			return
		}
		if (seen) return
		void displaySosLiftedNotification(
			key,
			t('field.notifications.push.sosLifted.title'),
			t('field.notifications.push.sosLifted.body'),
		)
	})

	const dismiss = useCallback(() => setShown(false), [])
	return { shown, dismiss }
}
