import { type NotificationFamily, isCriticalFamily } from '@faufil/domain'
import notifyKit, {
	AlarmType,
	AndroidCategory,
	AuthorizationStatus,
	EventType,
	TriggerType,
} from 'react-native-notify-kit'

import { Platform } from 'react-native'

import { logDiagnosticEvent } from '../diagnostic-log'
import { warnOnce } from '../warn-once'
import { createChannel } from './channel-setup'
import { readCriticalAlertState } from './critical-alert-state'
import { ensureCriticalFamilyChannels, syncCriticalFamilyChannel } from './critical-family-channel'
import { listenForegroundNotices } from './foreground-notice-kit'
import { iosPresentation } from './ios-presentation'
import { shareLaunchRead } from './launch-notification'
import { cancelAllNotifications, cancelDisplayedWhere } from './notify-kit-cancel'
import { QUIET_IOS_UPDATE, androidTextFields } from './text-presentation'
import type { NotificationProvider } from './types'

// react-native-notify-kit — a maintained, New Architecture/TurboModule-native fork
// of @notifee/react-native (archived, never validated past RN 0.73: under this
// app's Bridgeless runtime every call threw "native module not found" and crashed
// the app on-device). API-compatible with notifee, so this provider is a near 1:1
// translation of the previous notifee-backed implementation.
//
// The package defers resolving its TurboModule until the first call that
// needs it, but a missing native module still throws `getEnforcing`'s error there,
// and `registerBackgroundHandler` runs at module scope in index.js, before the app
// mounts. Every method degrades that throw (stale Gradle autolinking cache, module
// not rebuilt, as once for RNDeviceInfo, see device-info.ts) to "this notification
// feature is silently unavailable" instead of a startup crash.
const warn = warnOnce('notifications')
// res/drawable/ic_stat_faufil.xml: the launcher icon's white square shows as a blank.
const SMALL_ICON = 'ic_stat_faufil'

async function readLaunchNotification() {
	try {
		const initial = await notifyKit.getInitialNotification()
		if (!initial) return undefined
		// A cold start from a button: keep which one (the plain tap is 'default').
		const actionId = initial.pressAction?.id
		return actionId === undefined || actionId === 'default'
			? initial.notification.data
			: { ...initial.notification.data, action: actionId }
	} catch (error) {
		warn('getInitialNotificationData unavailable', error)
		return undefined
	}
}

// A failed repair must not swallow an urgent notification: `channelId` takes it.
async function androidChannelFor(family: NotificationFamily, channelId: string): Promise<string> {
	if (!isCriticalFamily(family) || Platform.OS !== 'android') return channelId
	return syncCriticalFamilyChannel(family).then(
		({ id }) => id,
		() => channelId,
	)
}

export const notifyKitProvider: NotificationProvider = {
	registerBackgroundHandler(onAction) {
		try {
			notifyKit.onBackgroundEvent(async ({ type, detail }) => {
				if (type !== EventType.ACTION_PRESS || !detail.pressAction) return
				await onAction?.({ ...detail.notification?.data, action: detail.pressAction.id })
			})
		} catch (error) {
			warn('registerBackgroundHandler unavailable', error)
		}
	},

	async getScheduledNotifications() {
		try {
			const triggers = await notifyKit.getTriggerNotifications()
			return triggers.flatMap(({ notification }) =>
				notification.id ? [{ id: notification.id, data: notification.data }] : [],
			)
		} catch (error) {
			warn('getScheduledNotifications unavailable', error)
			return []
		}
	},

	async ensureCriticalChannels(names) {
		if (Platform.OS !== 'android') return
		try {
			await ensureCriticalFamilyChannels(names)
		} catch (error) {
			warn('ensureCriticalChannels unavailable', error)
		}
	},

	async ensureChannel(channel) {
		try {
			await createChannel(channel)
		} catch (error) {
			warn('ensureChannel unavailable', error)
		}
	},

	async requestPermission(options) {
		try {
			await notifyKit.requestPermission(
				options?.criticalAlert ? { criticalAlert: true } : undefined,
			)
		} catch (error) {
			warn('requestPermission unavailable', error)
		}
	},

	// `getNotificationSettings()` never prompts; it only reads what the OS
	// already decided. `PROVISIONAL` (iOS's own "quiet" tier — notifications enabled but
	// non-interrupting) counts as granted here: there is genuinely nothing left to ask
	// for, same as `AUTHORIZED`.
	async getPermissionStatus() {
		try {
			const settings = await notifyKit.getNotificationSettings()
			if (
				settings.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
				settings.authorizationStatus === AuthorizationStatus.PROVISIONAL
			) {
				return 'granted'
			}
			if (settings.authorizationStatus === AuthorizationStatus.DENIED) return 'denied'
			return 'not-determined'
		} catch (error) {
			warn('getPermissionStatus unavailable', error)
			return 'not-determined'
		}
	},

	getCriticalAlertState: readCriticalAlertState,

	async displayNotification({
		id,
		title,
		body,
		channelId,
		data,
		family,
		largeIcon,
		iosAttachment,
		timeoutAfterMs,
		iosSound,
		silentUpdate,
	}) {
		try {
			const androidChannelId = await androidChannelFor(family, channelId)
			// `pressAction: { id: 'default' }` is required on Android for a tap on
			// this notification to raise a PRESS event at all (notify-kit requirement).
			await notifyKit.displayNotification({
				...(id ? { id } : {}),
				title,
				body,
				data,
				...(silentUpdate ? QUIET_IOS_UPDATE : iosPresentation(family, iosAttachment, iosSound)),
				android: {
					channelId: androidChannelId,
					smallIcon: SMALL_ICON,
					...(largeIcon ? { largeIcon } : {}),
					...(timeoutAfterMs ? { timeoutAfter: timeoutAfterMs } : {}),
					pressAction: { id: 'default' },
					...androidTextFields(body, silentUpdate),
				},
			})
		} catch (error) {
			warn('displayNotification unavailable', error)
		}
	},

	async displayOngoingNotification(params) {
		const { id, title, body, channelId, progress, timestampMs, data, largeIcon } = params
		try {
			await notifyKit.displayNotification({
				id,
				title,
				body,
				data,
				// iOS has no channel importance, no `ongoing` and no `onlyAlertOnce`;
				// re-displaying under the same `id` replaces the entry in the notification
				// centre but *re-alerts* on every replacement. Worse, notify-kit's validator
				// falls back to the loud defaults for any notification carrying no `ios` block
				// at all (`{ alert, badge, sound, banner, list }` all true,
				// validateIOSNotification.ts), so this one had to opt out explicitly — it was
				// producing a sounding banner per update, foreground included. `list: true` is
				// deliberate: the goal is to stop the interruption, not to hide the
				// notification, which stays consultable in the notification centre.
				//
				// `foregroundPresentationOptions` above only covers the app-foreground
				// case; it has no effect while backgrounded/locked, where this notification
				// re-displays every minute (the "Transmis HH:MM" line changes the body
				// on every render, and the cadence gate compares it unconditionally on
				// both platforms). Without an explicit `interruptionLevel`, iOS falls back to
				// `active`, which wakes the lock screen and banners on every one of those
				// re-displays. `passive` is the update-without-interrupting primitive: the
				// entry still refreshes in the notification centre (and jumps to the top,
				// marked "now"), but never wakes the screen or plays a sound, foreground or
				// background alike. Only here: `displayNotification` keeps its sound and alerting
				// level.
				ios: {
					foregroundPresentationOptions: {
						alert: false,
						badge: false,
						sound: false,
						banner: false,
						list: true,
					},
					interruptionLevel: 'passive',
				},
				android: {
					channelId,
					smallIcon: SMALL_ICON,
					// Non-dismissable while tracking runs, and `onlyAlertOnce` so the
					// frequent in-place updates never re-alert (belt-and-suspenders with
					// the channel's own LOW importance).
					ongoing: true,
					onlyAlertOnce: true,
					pressAction: { id: 'default' },
					...(progress ? { progress } : {}),
					// A count-up chronometer from `timestampMs`: "transmis il y a X" with no re-push.
					...(timestampMs !== undefined ? { showChronometer: true, timestamp: timestampMs } : {}),
					...(largeIcon ? { largeIcon } : {}),
				},
			})
		} catch (error) {
			warn('displayOngoingNotification unavailable', error)
		}
	},

	async scheduleNotification(notification) {
		const { id, title, body, channelId, atMs, data, action, alarm, largeIcon, family } =
			notification
		try {
			// iOS shows a button only through a registered category (a no-op on Android). This
			// replaces the whole category set: the Sortie's action is the only one the app has.
			if (action) {
				await notifyKit.setNotificationCategories([
					{ id: action.id, actions: [{ id: action.id, title: action.title, foreground: true }] },
				])
			}
			const familyIos = family ? iosPresentation(family).ios : undefined
			await notifyKit.createTriggerNotification(
				{
					id,
					title,
					body,
					data,
					ios: familyIos ?? {
						// Time-sensitive breaks through Focus modes and the scheduled summary;
						// Apple's Critical Alerts are a separate entitlement.
						interruptionLevel: alarm ? 'timeSensitive' : 'active',
						sound: 'default',
						...(action ? { categoryId: action.id } : {}),
					},
					android: {
						channelId: family ? await androidChannelFor(family, channelId) : channelId,
						smallIcon: SMALL_ICON,
						...(largeIcon ? { largeIcon } : {}),
						pressAction: { id: 'default', launchActivity: 'default' },
						...(action
							? {
									actions: [
										{
											title: action.title,
											pressAction: { id: action.id, launchActivity: 'default' },
										},
									],
								}
							: {}),
						...(alarm
							? {
									loopSound: true,
									category: AndroidCategory.ALARM,
								}
							: {}),
					},
				},
				{
					type: TriggerType.TIMESTAMP,
					timestamp: atMs,
					// The OS may otherwise hold the trigger back while the phone dozes.
					alarmManager: { type: AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE },
				},
			)
			return true
		} catch (error) {
			// Not `warnOnce`: every refused reminder has to reach the diagnostic log.
			logDiagnosticEvent('error', `[notifications] trigger ${id} refused: ${String(error)}`)
			return false
		}
	},

	async cancelNotification(id) {
		try {
			await notifyKit.cancelNotification(id)
		} catch (error) {
			warn('cancelNotification unavailable', error)
		}
	},

	cancelDisplayedWhere,
	cancelAllNotifications,

	getInitialNotificationData: shareLaunchRead(readLaunchNotification),
	onForegroundNotice: listenForegroundNotices,

	onNotificationPress(listener) {
		try {
			return notifyKit.onForegroundEvent(({ type, detail }) => {
				if (type === EventType.PRESS) listener(detail.notification?.data)
				// A button on the notification: the listener learns which one.
				if (type === EventType.ACTION_PRESS && detail.pressAction) {
					listener({ ...detail.notification?.data, action: detail.pressAction.id })
				}
			})
		} catch (error) {
			warn('onNotificationPress unavailable', error)
			return () => {}
		}
	},
}
