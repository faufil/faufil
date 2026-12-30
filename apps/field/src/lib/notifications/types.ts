import type { NotificationFamily } from '@faufil/domain'

import type { CriticalFamily } from './critical-family-channel'
import type { ForegroundNotice } from './foreground-notice'
import type { NotificationButton } from './notification-buttons'

// Mirrors ../location/types.ts: callers depend on this interface, never on a
// notification library, so the backing library swaps by changing index.ts's one import.
// Channel/data-generic: target validation stays in useNotificationNavigation.ts.
export interface NotificationChannel {
	id: string
	name: string
	// 'high' (default) alerts with sound and vibration; 'low' shows silently in the
	// shade (the mission notification, updated on every heartbeat).
	importance?: 'high' | 'low'
	// A channel that rings (sound + vibration) rather than just alerting; the Sortie
	// en solo's loud local alarm. Android only: iOS has no channels.
	alarm?: boolean
	// Android: this channel's earlier ids, moved to `id` then deleted.
	replaces?: readonly string[]
	// A res/raw sound and a vibration (wait, vibrate…, every value above 0).
	sound?: string
	vibrationPattern?: number[]
}

// A notification that fires at a given instant without the app running or the
// network being there. `id` is stable so scheduling again replaces the previous trigger.
export interface ScheduledNotification {
	id: string
	title: string
	body: string
	channelId: string
	atMs: number
	data?: NotificationData
	// A button on the notification that opens the app and reports its id back (see
	// `onNotificationPress`'s `data.action`).
	action?: { id: string; title: string }
	// Rings loudly until answered: looped sound, alarm category, time-sensitive on iOS.
	alarm?: boolean
	// Android: the badge on the right (notification-badge.ts).
	largeIcon?: string
	// SOS or Urgent: posted like `displayNotification` posts that family (channel, iOS level).
	family?: NotificationFamily
}

// Can this device ring through silent mode? 'unsupported' is iOS without entitlement.
export type CriticalAlertState =
	| 'granted'
	| 'denied'
	| 'not-determined'
	| 'unsupported'
	| 'unavailable'

export type NotificationData = Record<string, string | object | number>

// A read-only permission snapshot. Unlike `LocationPermissionState` it has no 'checking':
// `getPermissionStatus()` below always resolves to one of these three without prompting.
export type NotificationPermissionStatus = 'granted' | 'denied' | 'not-determined'

export type LaunchNotificationReader =
	| 'navigation'
	| 'solo-answer'
	| 'solo-answer-delivery'
	| 'operation-open'

export interface NotificationProvider {
	// Safe at module scope: index.js registers it before the app mounts (Android can call it
	// with the app killed).
	// `onAction` receives a button pressed while the app is not in the foreground: `data.action`
	// names it, `data.input` is the text typed, `data.notificationId` the notification pressed.
	registerBackgroundHandler(onAction?: (data: NotificationData) => Promise<void>): void

	// The triggers not fired yet. Empty when the module can't answer.
	getScheduledNotifications(): Promise<{ id: string; data?: NotificationData }[]>

	// iPhone: the buttons of every category a push may name, in the person's language. A no-op
	// on Android, where each notification carries its own.
	registerCategories(t: (key: string) => string): Promise<void>

	// Idempotent — safe to call every time a consumer hook mounts without
	// guarding against an "already created" state.
	ensureChannel(channel: NotificationChannel): Promise<void>
	// `criticalAlert` (iOS only) also asks for the Critical Alerts authorization, which the OS
	// only grants when the app carries Apple's entitlement.
	requestPermission(options?: { criticalAlert?: boolean }): Promise<void>
	// The SOS and Urgent channels (critical-family-channel.ts), Android only.
	ensureCriticalChannels(names: Record<CriticalFamily, string>): Promise<void>
	// Never prompts. On Android it repairs that channel before answering.
	getCriticalAlertState(): Promise<CriticalAlertState>
	// read-only, no OS prompt (unlike `requestPermission`): the disclosure sequence
	// tells "already granted" from "not decided yet" before showing its explanation screen.
	getPermissionStatus(): Promise<NotificationPermissionStatus>
	displayNotification(params: {
		// A stable id replaces an earlier notification for the same event.
		id?: string
		title: string
		body: string
		channelId: string
		data?: NotificationData
		// SOS or Urgent: Android posts on that family's channel, repaired
		// first; iOS delivers a Critical Alert (ignored without the authorization). On iOS every
		// family also picks its interruption level and sound (ios-presentation.ts).
		family: NotificationFamily
		// Android: the badge on the right (notification-badge.ts).
		largeIcon?: string
		// iOS: the badge as the thumbnail, a file iOS may move (ios-badge-attachment.ts).
		iosAttachment?: string
		// Android: removed after this long (`timeoutAfter`). iOS has no equivalent.
		timeoutAfterMs?: number
		// iOS: a sound other than the family's (the next point of a Tournée).
		iosSound?: string
		// Replaces the notification under `id` without sound, vibration or banner.
		silentUpdate?: boolean
		// Android shows these; iOS shows the registered `category`'s.
		buttons?: readonly NotificationButton[]
		category?: string
	}): Promise<void>

	// An ongoing (non-dismissable) notification updated in place by a stable `id`,
	// with an optional native progress bar and a chronometer timestamp (the live "transmis
	// il y a X"). Used only by the mission/status notification.
	displayOngoingNotification(params: {
		id: string
		title: string
		body: string
		channelId: string
		progress?: { max: number; current: number }
		// Milliseconds: a chronometer counting up from this instant (the last position report).
		timestampMs?: number
		largeIcon?: string // Android: the badge on the right (notification-badge.ts).
		data?: NotificationData
		buttons?: readonly NotificationButton[]
		category?: string
	}): Promise<boolean> // False: refused (or no native module), so the caller tries again.

	// A local, time-triggered notification (works with no network). False: refused.
	scheduleNotification(notification: ScheduledNotification): Promise<boolean>

	// Removes a displayed notification by id, and a scheduled one with the same id (the ongoing
	// mission notification when tracking stops, an SOS and its reminder once taken in charge).
	cancelNotification(id: string): Promise<boolean> // False: refused, as above.
	// Removes the displayed notifications whose `data` the predicate picks.
	cancelDisplayedWhere(picks: (data: NotificationData) => boolean): Promise<void>
	// Removes every notification of this app, displayed or scheduled (sign-out).
	cancelAllNotifications(): Promise<void>

	// The `data` payload of the notification that cold-launched the app, once per reader.
	getInitialNotificationData(
		reader: LaunchNotificationReader,
	): Promise<NotificationData | undefined>
	// iOS: a notification this app displayed while it was open. iOS shows no banner
	// for it, the app shows its own message. Never fires on Android.
	onForegroundNotice(listener: (notice: ForegroundNotice) => void): () => void
	// Fires on a press while the app is already running (not other event types
	// like dismissal), with that notification's `data` payload.
	onNotificationPress(listener: (data: NotificationData | undefined) => void): () => void
}
