import { useEffect, useState } from 'react'
import { AppState } from 'react-native'

import { notificationProvider } from '../lib/notifications'
import { SOLO_CHECK_IN_ACTION_ID } from '../lib/notifications/solo-outing'
import type { NotificationData } from '../lib/notifications/types'
import { onSoloAnswer, takeSoloAnswer } from '../lib/solo-answer'

// « Tout va bien » on the notification's button, from the three places it can come:
// the app on screen, a cold start, or the background handler's kept answer.
export function useSoloNotificationAnswer(
	outingId: string | null,
	checkIn: (at: number) => Promise<void>,
): void {
	// Kept as a request until the Sortie is loaded: a cold start from the button reports it
	// before `field.missionContext` has answered.
	const [request, setRequest] = useState<{ outingId: unknown; at: number } | null>(null)

	useEffect(() => {
		const onData = (data: NotificationData | undefined) => {
			if (data?.action !== SOLO_CHECK_IN_ACTION_ID) return
			setRequest({ outingId: data.soloOutingId, at: Date.now() })
		}
		void notificationProvider.getInitialNotificationData('solo-answer').then(onData)
		return notificationProvider.onNotificationPress(onData)
	}, [])

	useEffect(() => {
		if (outingId === null) return
		const take = () => {
			void takeSoloAnswer(outingId).then((answer) => {
				if (answer) setRequest(answer)
			})
		}
		take()
		const unsubscribe = onSoloAnswer(take)
		const subscription = AppState.addEventListener('change', (state) => {
			if (state === 'active') take()
		})
		return () => {
			unsubscribe()
			subscription.remove()
		}
	}, [outingId])

	useEffect(() => {
		if (request === null || outingId === null) return
		setRequest(null)
		// A button left over from an earlier Sortie answers nothing.
		if (request.outingId !== undefined && request.outingId !== outingId) return
		void checkIn(request.at)
	}, [request, outingId, checkIn])
}
