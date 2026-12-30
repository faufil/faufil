// The one contract every push transport implements client-side.
// Adding a transport (FCM, a future Meshtastic channel) costs three additions: a channel
// constant in `@faufil/domain`'s `deviceChannelSchema`, a server transport plus its line in
// `packages/shared/src/push/transports.ts`, and a client provider plus its place in the
// ordered per-platform list `startPush` selects from (see push-notifications.ts).
import type { DeviceChannel } from '@faufil/domain'

export interface PushProviderHandlers {
	// A fresh or renewed address (UnifiedPush endpoint, APNs token, …) — register it.
	onAddress(address: string): void
	// The address is no longer valid (distributor uninstalled, subscription expired).
	onAddressRevoked(): void
	// A push arrived, raw and unparsed. APNs calls this in the foreground only: otherwise iOS
	// renders the alert itself from the payload's loc-keys (see the server's `apns-transport`).
	onMessage(raw: string): void
	// No address (no network, a refused token): `startPush` calls `start()` again later.
	onError(error: unknown): void
	// The transport is missing on this device (no Google services): nothing to retry.
	onUnavailable(): void
}

export interface PushProvider {
	readonly channel: DeviceChannel
	// Whether this transport is usable on this device right now (native module linked,
	// distributor/OS prerequisite present): read fresh, it can change across launches.
	isAvailable(): boolean
	// Wire the handlers and kick off registration, for the selected provider only. Called
	// again on each retry: a new call replaces the previous listeners, so no push runs twice.
	start(handlers: PushProviderHandlers): void
	stop(): void // unmount, sign-out
}
