// (revision of 2026-12-27) — the location SDK's foreground-service notification,
// which Android keeps as long as positions are acquired. It used to sit on a channel the SDK
// creates itself at normal importance (read in the 4.3.3 binary), next to our own notification:
// two permanent notifications. It now goes on our silent channel and carries the useful text,
// so at rest it is the only one.
//
// The text lives here, not in the provider's runtime state: `buildSdkConfig` reads it, so a
// `ready({reset: true})` or a `reset()` (start or end of a Sortie en solo) keeps the last text
// instead of falling back to the default one; and the headless task, which never calls
// `ready()`, applies it with `setConfig` through the same function.

import { Platform } from 'react-native'
import BackgroundGeolocation, { type Config } from 'react-native-background-geolocation'

import { createI18nInstance } from '@faufil/i18n'

import { loadStoredLanguage } from '../language'
import { MISSION_NOTIFICATION_CHANNEL_ID, ensureMissionNotificationChannel } from '../notifications'
import type { ServiceNotificationText } from '../notifications/tracking-notification'
import { deleteUnusedChannels } from '../notifications/unused-channels'

type NotificationConfig = NonNullable<NonNullable<Config['app']>['notification']>

// The SDK's own channel in older versions: `<applicationId>.TSLocationManager` (its documented
// default), for the release and the debug builds.
export const SDK_DEFAULT_CHANNEL_IDS = [
	'com.navisfield.TSLocationManager',
	'com.navisfield.debug.TSLocationManager',
] as const

// Shown until the first text is known (a cold start, before the mission context is read).
const DEFAULT_TEXT: ServiceNotificationText = { title: 'Faufil', text: 'Suivi actif' }

let current: ServiceNotificationText = DEFAULT_TEXT

export function serviceNotificationConfig(): NotificationConfig {
	return {
		title: current.title,
		text: current.text,
		// Our channel, silent (`low`): the notification sits in the silent part of the shade.
		channelId: MISSION_NOTIFICATION_CHANNEL_ID,
		// Shown the whole time positions are acquired, still or moving: at rest it is the only
		// tracking notification. Without it the SDK shows it only while it detects motion.
		sticky: true,
		// Android 7 only (`NotificationPriority.Low` as a literal): from Android 8 the
		// channel's importance decides.
		priority: -1,
		smallIcon: 'drawable/ic_stat_faufil', // As notify-kit-provider.ts
	}
}

// The silent channel, created before the SDK posts on it, and the SDK's former channel removed
// once nothing shows on it any more (unused-channels.ts; a later call retries).
export async function ensureServiceNotificationChannel(): Promise<void> {
	if (Platform.OS !== 'android') return
	try {
		const i18n = createI18nInstance(await loadStoredLanguage())
		await ensureMissionNotificationChannel((key) => i18n.t(key))
		await deleteUnusedChannels(SDK_DEFAULT_CHANNEL_IDS)
	} catch (error) {
		console.warn('[serviceNotification] channel setup failed', error)
	}
}

// Kept for the next `ready()`/`reset()` and applied now. False when `setConfig` failed (the SDK
// not ready yet): the caller sends it again on its next render, at most a minute later.
export async function applyServiceNotification(text: ServiceNotificationText): Promise<boolean> {
	current = text
	try {
		await BackgroundGeolocation.setConfig({ app: { notification: serviceNotificationConfig() } })
		return true
	} catch (error) {
		console.warn('[serviceNotification] setConfig failed', error)
		return false
	}
}
