// The APNs token, from the app's own native module (ios/NavisField/NavisApns.m,
// fed by AppDelegate.swift). Read off `NativeModules` like device-info.ts: an absent module
// (Android, a build without the file) is `null`, never a throw.
import { NativeEventEmitter, NativeModules, Platform } from 'react-native'

export interface ApnsRegistrar {
	// Asks iOS for the device token (hex). Rejects when iOS refuses one (no `aps-environment`
	// entitlement, no network on first launch).
	requestToken(): Promise<string>
	// Every token iOS hands over after that: a token can change while the app runs. Both
	// listeners return their unsubscribe.
	onToken(listener: (token: string) => void): () => void
	// A push that arrived with the app in the foreground (its payload, without `aps`). While
	// someone listens, iOS leaves the display to the app.
	onMessage(listener: (payload: Record<string, unknown>) => void): () => void
}

interface NavisApnsModule {
	requestToken(): Promise<string>
	addListener(eventType: string): void
	removeListeners(count: number): void
}

export function nativeApnsRegistrar(): ApnsRegistrar | null {
	if (Platform.OS !== 'ios') return null
	const module = NativeModules.NavisApns as NavisApnsModule | null | undefined
	if (!module) return null
	const emitter = new NativeEventEmitter(module)
	const listen = <T>(event: string, listener: (value: T) => void) => {
		const subscription = emitter.addListener(event, listener)
		return () => subscription.remove()
	}
	return {
		requestToken: () => module.requestToken(),
		onToken: (listener) => listen('NavisApnsToken', listener),
		onMessage: (listener) => listen('NavisApnsMessage', listener),
	}
}
