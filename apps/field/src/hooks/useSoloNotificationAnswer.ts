import { useEffect, useState } from 'react'
import { AppState } from 'react-native'

import { notificationProvider } from '../lib/notifications'
import type { NotificationData } from '../lib/notifications/types'
import { isSoloAnswerClaimed, onSoloAnswer, takeSoloAnswer } from '../lib/solo-answer'
import { isNewSoloPress } from '../lib/solo-press'

// « Tout va bien », left to SoloAnswerDelivery when no open section claims its Operation, from
// the app on screen, a cold start, or the background handler's kept answer.
export function useSoloNotificationAnswer(
	outingId: string | null,
	checkIn: (at: number) => Promise<void>,
): void {
	// Kept until the Sortie is loaded: a cold start reports it before `field.missionContext`.
	const [request, setRequest] = useState<{ outingId: unknown; at: number } | null>(null)

	useEffect(() => {
		const onData = (data: NotificationData | undefined) => {
			const id = data?.operationId
			if ((typeof id === 'string' && !isSoloAnswerClaimed(id)) || !isNewSoloPress(data)) return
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
