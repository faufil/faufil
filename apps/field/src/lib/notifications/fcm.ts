// Android push through Firebase Cloud Messaging, managed tier only. The
// server sends a data-only message whose `data.payload` is the same categorical JSON as a
// UnifiedPush message, so the rendering path is the shared one (push-message.ts, notify-kit,
// i18n strings): no native Android strings.
//
// The Firebase SDK is the only thing that knows about this file. It is required lazily: the
// native module is linked on Android only (react-native.config.js keeps it out of iOS), and
// a self-hosted instance never announces `fcm`, so `start()` and `getToken()` never run there
// and the phone never asks Google for a token. `firebase.json` turns FCM's auto-init off for
// the same reason.
import { Platform } from 'react-native'

import { createI18nInstance } from '@faufil/i18n'

import { loadStoredLanguage } from '../language'
import { backgroundContentFetcher } from './background-content'
import { displayFamilyNotification, ensureFamilyNotificationChannels } from './index'
import { handlePushMessage } from './push-message'
import type { PushProvider } from './push-provider'

type MessagingModule = typeof import('@react-native-firebase/messaging')
type AppModule = typeof import('@react-native-firebase/app')
interface FcmMessage {
	data?: Record<string, string | object>
}

function messagingModule(): MessagingModule {
	return require('@react-native-firebase/messaging') as MessagingModule
}

function appModule(): AppModule {
	return require('@react-native-firebase/app') as AppModule
}

// The JSON the server put in `data.payload`, or null for a message that isn't ours.
export function fcmPayload(message: FcmMessage): string | null {
	const raw = message.data?.payload
	return typeof raw === 'string' ? raw : null
}

// Google Play services, asked once at launch (the answer is asynchronous on the New
// Architecture, the contract's `isAvailable()` is not). `unknown` until it answers: the
// provider stays a candidate, and `start()` waits for the answer before asking for a token.
let playServices: 'unknown' | 'available' | 'missing' = 'unknown'
let playServicesCheck: Promise<boolean> | null = null

function checkPlayServices(): Promise<boolean> {
	if (!playServicesCheck) {
		playServicesCheck = appModule()
			.getUtils()
			.getPlayServicesStatus()
			.then((status) => status.isAvailable)
			.catch(() => false)
			.then((available) => {
				playServices = available ? 'available' : 'missing'
				return available
			})
	}
	return playServicesCheck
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

export const fcmProvider: PushProvider = {
	channel: 'fcm',
	isAvailable() {
		if (!isFcmLinked()) return false
		void checkPlayServices()
		return playServices !== 'missing'
	},
	start(handlers) {
		void (async () => {
			// A device without Google services (a de-Googled phone, an emulator image without
			// Play): no token, no error, the app works as before.
			if (!(await checkPlayServices())) return
			const messaging = messagingModule()
			const instance = messaging.getMessaging()
			messaging.onTokenRefresh(instance, (token) => handlers.onAddress(token))
			// App in the foreground. In the background or closed, the handler registered in
			// index.js takes the message instead.
			messaging.onMessage(instance, (message) => {
				const raw = fcmPayload(message)
				if (raw) handlers.onMessage(raw)
			})
			const token = await messaging.getToken(instance)
			if (token) handlers.onAddress(token)
		})().catch((error: unknown) => {
			console.warn('[push] fcmProvider start failed', error)
		})
	},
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
