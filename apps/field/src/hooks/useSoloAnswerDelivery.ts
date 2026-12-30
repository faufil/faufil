import { useEffect } from 'react'
import { AppState } from 'react-native'

import { onConnectivityChange } from '../lib/connectivity'
import { notificationProvider } from '../lib/notifications'
import type { NotificationData } from '../lib/notifications/types'
import { isSoloAnswerClaimed, onSoloAnswer, onSoloClaimReleased } from '../lib/solo-answer'
import { deliverSoloAnswer } from '../lib/solo-answer-delivery'
import { keepSoloPress } from '../lib/solo-press'
import { useTRPCClient } from '../lib/trpc'

// Mounted above the Operation screens (RootNavigator), for the « Tout va bien »
// pressed while no Sortie section is there to take it.
export function SoloAnswerDelivery(): null {
	const trpcClient = useTRPCClient()

	useEffect(() => {
		const onData = (data: NotificationData | undefined) => {
			// The open Sortie takes its own; a press already seen is not kept a second time.
			if (!isSoloAnswerClaimed(data?.operationId)) void keepSoloPress(data)
		}
		const deliver = () => void deliverSoloAnswer(trpcClient)
		void notificationProvider.getInitialNotificationData('solo-answer-delivery').then(onData)
		deliver()
		const unsubscribes = [
			notificationProvider.onNotificationPress(onData),
			onSoloAnswer(deliver),
			onSoloClaimReleased(deliver),
			onConnectivityChange((state) => {
				if (state.online) deliver()
			}),
		]
		const appState = AppState.addEventListener('change', (state) => {
			if (state === 'active') deliver()
		})
		return () => {
			for (const unsubscribe of unsubscribes) unsubscribe()
			appState.remove()
		}
	}, [trpcClient])

	return null
}
