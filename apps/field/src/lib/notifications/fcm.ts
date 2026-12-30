// Android push through Firebase Cloud Messaging, managed tier only. The
// server sends a data-only message whose `data.payload` is the same categorical JSON as a
// UnifiedPush message, so the rendering path is the shared one (push-message.ts, notify-kit,
// i18n strings): no native Android strings.
//
// The Firebase SDK is required lazily: it is linked on Android only, and a self-hosted
// instance never announces `fcm`, so the phone never asks Google for a token there.
// `firebase.json` turns FCM's auto-init off for the same reason.
import { Platform } from 'react-native'

import { createI18nInstance } from '@faufil/i18n'

import { loadStoredLanguage } from '../language'
import { backgroundContentFetcher } from './background-content'
import { displayFamilyNotification, ensureFamilyNotificationChannels } from './index'
import { backgroundOperationStatus } from './operation-opened-io'
import { checkPlayServices, playServicesKnownMissing } from './play-services'
import { handlePushMessage } from './push-message'
import type { PushProvider, PushProviderHandlers } from './push-provider'

type MessagingModule = typeof import('@react-native-firebase/messaging')
interface FcmMessage {
	data?: Record<string, string | object>
}

function messagingModule(): MessagingModule {
	return require('@react-native-firebase/messaging') as MessagingModule
}

// The JSON the server put in `data.payload`, or null for a message that isn't ours.
export function fcmPayload(message: FcmMessage): string | null {
	const raw = message.data?.payload
	return typeof raw === 'string' ? raw : null
}

function isFcmLinked(): boolean {
	if (Platform.OS !== 'android') return false
	try {
		messagingModule()
		return true
	} catch {
		return false
	}
}

// A `start()` replaces the previous one's listeners; `generation` drops one overtaken meanwhile.
let generation = 0
let stopListeners = () => {}

function stopFcmListeners(): void {
	generation += 1
	stopListeners()
	stopListeners = () => {}
}

async function startFcm(handlers: PushProviderHandlers, current: number): Promise<void> {
	// A device without Google services (a de-Googled phone, an emulator image without
	// Play): no token, no error, the app works as before.
	const available = await checkPlayServices()
	if (current !== generation) return
	if (!available) {
		handlers.onUnavailable()
		return
	}
	const messaging = messagingModule()
	const instance = messaging.getMessaging()
	const stopToken = messaging.onTokenRefresh(instance, (token) => handlers.onAddress(token))
	// App in the foreground. In the background or closed, the handler registered in
	// index.js takes the message instead.
	const stopMessage = messaging.onMessage(instance, (message) => {
		const raw = fcmPayload(message)
		if (raw) handlers.onMessage(raw)
	})
	stopListeners = () => {
		stopToken()
		stopMessage()
	}
	const token = await messaging.getToken(instance)
	if (current !== generation) return
	if (token) handlers.onAddress(token)
	else handlers.onError(new Error('FCM returned no token'))
}

export const fcmProvider: PushProvider = {
	channel: 'fcm',
	isAvailable() {
		if (!isFcmLinked()) return false
		return !playServicesKnownMissing()
	},
	start(handlers) {
		stopFcmListeners()
		const current = generation
		startFcm(handlers, current).catch((error: unknown) => {
			if (current === generation) handlers.onError(error)
		})
	},
	stop: stopFcmListeners,
}

// App in the background or closed: FCM wakes a headless JS context that has no React tree, so
// the language, the channels and the session are read here, like the geolocation task.
export async function handleBackgroundFcmMessage(message: FcmMessage): Promise<void> {
	const raw = fcmPayload(message)
	if (!raw) return
	const i18n = createI18nInstance(await loadStoredLanguage())
	const translate = (key: string, options?: Record<string, unknown>) => i18n.t(key, options)
	await ensureFamilyNotificationChannels(translate)
	await handlePushMessage(raw, {
		translate,
		language: i18n.language,
		fetchContent: await backgroundContentFetcher(),
		operationOpened: { status: await backgroundOperationStatus() },
		displayPush: displayFamilyNotification,
		onError: (error) => console.warn('[push] background FCM message not shown', error),
	})
}

// Called from index.js, outside any component tree, as Android requires.
export function registerFcmBackgroundHandler(): void {
	if (!isFcmLinked()) return
	const messaging = messagingModule()
	messaging.setBackgroundMessageHandler(messaging.getMessaging(), handleBackgroundFcmMessage)
}
