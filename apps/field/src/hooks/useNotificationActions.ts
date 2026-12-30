import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useQueryClient } from '@tanstack/react-query'
import { type RefObject, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AppState } from 'react-native'

import { settleOwnAlertGesture } from '../lib/notifications/alert-follow-up'
import {
	clearInAppAction,
	onInAppAction,
	peekInAppAction,
} from '../lib/notifications/in-app-action'
import { runInAppAction } from '../lib/notifications/run-in-app-action'
import { useTRPC, useTRPCClient } from '../lib/trpc'
import type { MainTabParamList, RootStackParamList } from '../navigation'
import type { FieldOutboxApi } from './useFieldOutbox'
import { useFieldSession } from './useFieldSession'
import type { LocatedAsset } from './useMapNavigationTargets'
import { useOperationOpenedNotification } from './useOperationOpenedNotification'
import type { ResponderAlert } from './useResponderAlerts'

interface Props {
	operationId: string
	navigation: NativeStackNavigationProp<RootStackParamList, 'Main'>
	tabNavigationRef: RefObject<BottomTabNavigationProp<MainTabParamList> | null>
	openAlert: (logEntryId: string | null) => void
	alerts: readonly ResponderAlert[]
	locateAsset: (asset: LocatedAsset) => void
	outbox: FieldOutboxApi
}

// The buttons that open the app, done once this Operation is on screen. Pressed on another
// Operation's notification, the app offers to go there: the gesture never lands elsewhere.
export function useNotificationActions(props: Props): void {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const trpcClient = useTRPCClient()
	const queryClient = useQueryClient()
	const latest = useRef(props)
	latest.current = props
	const { session } = useFieldSession()
	const latestUserId = useRef<string | null>(null)
	latestUserId.current = session?.user.id ?? null
	const asked = useRef<string | null>(null)
	const goTo = (id: string) => props.navigation.replace('Main', { operationId: id })
	useOperationOpenedNotification(props.operationId, goTo) // « Opération ouverte », no question
	useEffect(() => {
		let running = false
		const run = async () => {
			const action = await peekInAppAction()
			if (!action || running) return
			const p = latest.current
			const target = action.operationId
			if (target && target !== p.operationId) {
				if (asked.current === action.key) return
				asked.current = action.key
				Alert.alert(t('field.notifications.actions.otherOperation'), undefined, [
					{ text: t('common.cancel'), style: 'cancel', onPress: () => void clearInAppAction() },
					{
						text: t('field.notifications.actions.goToOperation'),
						onPress: () => p.navigation.replace('Main', { operationId: target }),
					},
				])
				return
			}
			running = true
			await clearInAppAction()
			const say = (key: string) => Alert.alert(t(key))
			await runInAppAction(action, p.operationId, {
				openAlert: (logEntryId) => {
					p.openAlert(logEntryId)
					p.tabNavigationRef.current?.navigate('Alerts')
				},
				openMap: () => p.tabNavigationRef.current?.navigate('Map'),
				locateAlert: async (alertId) => {
					const listed = await queryClient
						.fetchQuery(trpc.alert.listForResponder.queryOptions({ operationId: p.operationId }))
						.catch(() => null)
					const alert = listed?.alerts.find((candidate) => candidate.id === alertId)
					if (alert) p.locateAsset({ id: alert.assetId, name: alert.assetName, crewUserIds: [] })
				},
				userId: latestUserId.current,
				acknowledge: async (id) => {
					const alert = await trpcClient.alert.acknowledge.mutate({ id })
					void queryClient.invalidateQueries({
						queryKey: trpc.alert.listForResponder.queryKey({ operationId: p.operationId }),
					})
					return alert
				},
				settleAlert: (id) => void settleOwnAlertGesture(id, 'acknowledged'),
				currentDispatchId: async () => {
					const current = await queryClient.fetchQuery(
						trpc.poiAssignment.myCurrent.queryOptions({ operationId: p.operationId }),
					)
					return current && !current.arrivedAt ? current.id : null
				},
				submit: (entry) => p.outbox.submit(entry),
				say,
			}).finally(() => {
				running = false
			})
		}
		void run()
		const unsubscribe = onInAppAction(() => void run())
		const subscription = AppState.addEventListener('change', (state) => {
			if (state === 'active') void run()
		})
		return () => {
			unsubscribe()
			subscription.remove()
		}
	}, [t, trpc, trpcClient, queryClient])
}
