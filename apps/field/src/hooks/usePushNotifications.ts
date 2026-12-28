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
import { unifiedPushProvider } from '../lib/notifications/unified-push'
import { useTRPCClient } from '../lib/trpc'
import type { MainTabParamList } from '../navigation'
import type { NotificationNavigationTarget } from './useNotificationNavigation'

// This platform's providers, in preference order. Android tries
// UnifiedPush first (never short-circuiting a distributor the user deliberately installed),
// then FCM on the managed tier. iOS has just the one, APNs.
const PROVIDERS_BY_PLATFORM = {
	android: [unifiedPushProvider, fcmProvider],
	ios: [apnsProvider],
} as const

// Mounts the push-notification pipeline once an
// Operation session is active (in MainTabs, like the other notification hooks): ask the
// server which channels it can deliver on, then let `startPush` pick the first provider both
// available on this device and announced, register it with the device registry, and
// render incoming categorical alerts deduped by `logEntryId`. Registration is per-User/device,
// so this needs no Operation args.
//
// Where no provider is both available and announced (UnifiedPush isn't wired yet, see
// unified-push.ts; FCM and APNs need the managed tier, FCM also Google services), `startPush`
// no-ops and the app relies on the in-app/heartbeat fallback, best-effort.
//
// The notification permission is asked once, by the disclosure flow
// (usePermissionDisclosureFlow). This hook waits for it: no address is registered, and no
// token asked from Google, before the user has allowed notifications.
export function usePushNotifications({
	activeTab,
	notificationsGranted,
}: {
	activeTab: keyof MainTabParamList
	notificationsGranted: boolean
}): void {
	// Read when a push lands, like useMessageNotifications: a tab switch must not restart push.
	const activeTabRef = useRef(activeTab)
	activeTabRef.current = activeTab
	// The plain vanilla client (`.mutate()`/`.query()` directly), like usePositionTracking — a
	// provider's callbacks fire outside React's render cycle.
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

		// Describe this device to the registry on every register/refresh, as well as
		// when someone submits feedback. Read per registration rather than once at mount:
		// the callback can fire long after (a provider that only becomes available later, an
		// address rotation), and the app may have been updated in between. Never blocks or
		// fails registration — a failed read degrades to nulls, and the server leaves
		// whatever it already knew in place.
		const describeDevice = async () => {
			const info = await getDeviceInfo().catch(() => null)
			return buildDeviceRegistrationFields(info, getAppVersionValue())
		}

		const platform = Platform.OS === 'ios' ? 'ios' : 'android'

		void trpcClient.device.pushChannels
			.query()
			.catch((error) => {
				onError(error)
				return []
			})
			.then((announcedChannels) => {
				startPush({
					providers: [...PROVIDERS_BY_PLATFORM[platform]],
					announcedChannels,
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
					isSuppressed: (target) =>
						shouldSuppressNotification(
							activeTabRef.current,
							target as NotificationNavigationTarget,
							AppState.currentState === 'active',
						),
					onError,
				})
			})
		// Mount-once: the selected provider holds the callbacks for the app session.
	}, [trpcClient, t, language, notificationsGranted])
}
