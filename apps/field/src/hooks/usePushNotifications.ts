import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { AppState, Platform } from 'react-native'

import { getAppVersionValue } from '../lib/app-version'
import { getDeviceInfo } from '../lib/device-info'
import { buildDeviceRegistrationFields } from '../lib/device-registration-payload'
import { shouldSuppressNotification } from '../lib/notification-suppression'
import {
	displayFamilyNotification,
	ensureFamilyNotificationChannels,
	getCriticalAlertState,
} from '../lib/notifications'
import { apnsProvider } from '../lib/notifications/apns'
import { clearExpiredNotificationsWhenActive } from '../lib/notifications/clear-expired'
import { fcmProvider } from '../lib/notifications/fcm'
import { startPush } from '../lib/notifications/push-notifications'
import { subscribeToRetryTriggers } from '../lib/notifications/push-retry-triggers'
import { unifiedPushProvider } from '../lib/notifications/unified-push'
import { useTRPCClient } from '../lib/trpc'
import type { MainTabParamList } from '../navigation'
import type { NotificationNavigationTarget } from './useNotificationNavigation'

// This platform's providers, in preference order. Android tries UnifiedPush first (never
// short-circuiting a distributor the user installed), then FCM. iOS has APNs.
const PROVIDERS_BY_PLATFORM = {
	android: [unifiedPushProvider, fcmProvider],
	ios: [apnsProvider],
} as const

// Mounts the push pipeline once an Operation is on screen (in MainTabs): `startPush` asks the
// server which channels it delivers on, picks the first provider both available here and
// announced, registers it, retrying any failed step, and renders incoming pushes deduped by
// `logEntryId`. Registration is per User and device.
//
// Where no provider is both available and announced (UnifiedPush isn't wired yet, see
// unified-push.ts; FCM and APNs need the managed tier, FCM also Google services), `startPush`
// no-ops and the app relies on the in-app/heartbeat fallback, best-effort.
//
// It waits for the notification permission (usePermissionDisclosureFlow): no address is
// registered, and no token asked from Google, before the user has allowed notifications.
export function usePushNotifications({
	operationId,
	activeTab,
	notificationsGranted,
}: {
	operationId: string
	activeTab: keyof MainTabParamList
	notificationsGranted: boolean
}): void {
	// Read when a push lands, like useMessageNotifications: a tab switch must not restart push.
	const activeTabRef = useRef(activeTab)
	activeTabRef.current = activeTab
	const operationIdRef = useRef(operationId)
	operationIdRef.current = operationId
	// The plain client: a provider's callbacks fire outside React's render cycle.
	const trpcClient = useTRPCClient()
	const { t, i18n } = useTranslation()
	const language = i18n.language
	useEffect(clearExpiredNotificationsWhenActive, []) // iPhone: no 12 h timer

	useEffect(() => {
		if (!notificationsGranted) return
		const ensureChannelAndPermission = async () => {
			await ensureFamilyNotificationChannels(t)
		}
		const onError = (error: unknown) => console.warn('[push] notification pipeline error', error)

		// Describe this device on every register/refresh, read each time: the callback can fire
		// long after mount, the app updated in between. A failed read degrades to nulls.
		const describeDevice = async () => {
			const info = await getDeviceInfo().catch(() => null)
			return buildDeviceRegistrationFields(info, getAppVersionValue())
		}

		const platform = Platform.OS === 'ios' ? 'ios' : 'android'

		return startPush({
			providers: [...PROVIDERS_BY_PLATFORM[platform]],
			fetchAnnouncedChannels: () => trpcClient.device.pushChannels.query(),
			ensureChannelAndPermission,
			registerAddress: async ({ channel, address }) =>
				trpcClient.device.register.mutate({
					platform,
					channel,
					address,
					...(await describeDevice()),
					// Tell the server whether urgent pushes can pierce on this
					// device; it sends an ordinary notification otherwise.
					criticalGranted: (await getCriticalAlertState()) === 'granted',
				}),
			deregisterAddress: (address) => trpcClient.device.deregister.mutate({ address }),
			displayPush: displayFamilyNotification,
			translate: t,
			// The name and the text, asked with this session on receipt.
			fetchContent: (logEntryId) => trpcClient.notification.content.query({ logEntryId }),
			language,
			// « Opération ouverte »: nothing for the Operation on screen, nor for one closed since.
			operationOpened: {
				onScreen: () => (AppState.currentState === 'active' ? operationIdRef.current : null),
				status: (id) => trpcClient.operation.get.query({ id }).then((op) => op?.status ?? 'GONE'),
			},
			isSuppressed: (target) =>
				shouldSuppressNotification(
					activeTabRef.current,
					target as NotificationNavigationTarget,
					AppState.currentState === 'active',
				),
			subscribeToRetryTriggers,
			onError,
		})
		// Unmount (sign-out included) stops every retry and listener.
	}, [trpcClient, t, language, notificationsGranted])
}
