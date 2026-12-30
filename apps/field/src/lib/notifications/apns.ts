// And §8: iOS push through APNs, as a `PushProvider`.
// iOS hands the app a device token (apns-native.ts); `startPush` registers it with the device
// registry so the managed tier can reach this iPhone. iOS draws the alert itself from
// the payload's loc-keys and the app's Localizable.strings (scripts/ios-push-strings.js) when
// the app is in the background or closed. In the foreground the push comes to `onMessage`, so
// `startPush` dedups and suppresses it as on Android. A tap goes through react-native-notify-
// kit's press event, like a local notification.
//
// A changed token is registered like a new one. The old one stays on the server until APNs
// refuses it (410, or 400 BadDeviceToken), and the dispatcher then deletes it (`pruneAddress`).
import { type ApnsRegistrar, nativeApnsRegistrar } from './apns-native'
import type { PushProvider } from './push-provider'

export function createApnsProvider(registrar: () => ApnsRegistrar | null): PushProvider {
	// A second `start` (a retry, the hook's effect re-running) replaces the first one's listeners.
	let stopPrevious = () => {}
	return {
		channel: 'apns',
		isAvailable: () => registrar() !== null,
		start(handlers) {
			const native = registrar()
			if (!native) return
			let last: string | null = null
			const take = (token: string) => {
				if (!token || token === last) return
				last = token
				handlers.onAddress(token)
			}
			stopPrevious()
			// Listen first: iOS can answer before `requestToken()`'s promise is read.
			const stopToken = native.onToken(take)
			const stopMessage = native.onMessage((payload) => handlers.onMessage(JSON.stringify(payload)))
			stopPrevious = () => {
				stopToken()
				stopMessage()
			}
			native
				.requestToken()
				.then(take)
				.catch((error: unknown) => handlers.onError(error)) // retried by startPush
		},
		stop: () => stopPrevious(),
	}
}

export const apnsProvider = createApnsProvider(nativeApnsRegistrar)
