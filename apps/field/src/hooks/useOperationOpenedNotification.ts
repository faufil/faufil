import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'

import { operationOpenedIn } from '@faufil/domain'

import { notificationProvider } from '../lib/notifications'
import { dismissOperationOpened } from '../lib/notifications/operation-opened-io'
import type { NotificationData } from '../lib/notifications/types'

// « Opération ouverte », on the screen that shows an Operation or the list of them. A tap,
// or « Ouvrir », opens the Operation it names, even over another one, app closed or not. Once
// the person is in an Operation, its notification goes.
export function useOperationOpenedNotification(
	operationId: string | null,
	openOperation: (operationId: string) => void,
): void {
	const latest = useRef({ operationId, openOperation })
	latest.current = { operationId, openOperation }

	useEffect(() => {
		if (!operationId) return
		void dismissOperationOpened(operationId)
		const subscription = AppState.addEventListener('change', (state) => {
			if (state === 'active') void dismissOperationOpened(operationId)
		})
		return () => subscription.remove()
	}, [operationId])

	useEffect(() => {
		const onPress = (data: NotificationData | undefined) => {
			const target = operationOpenedIn(data)
			if (target && target !== latest.current.operationId) latest.current.openOperation(target)
		}
		void notificationProvider.getInitialNotificationData('operation-open').then(onPress)
		return notificationProvider.onNotificationPress(onPress)
	}, [])
}
