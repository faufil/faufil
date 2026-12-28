// The one contract every push transport implements client-side.
// Adding a transport (FCM, a future Meshtastic channel) costs exactly three
// additions and nothing else moves: a channel constant in `@faufil/domain`'s
// `deviceChannelSchema`, a server transport plus its line in
// `packages/shared/src/push/transports.ts`, and a client provider plus its place in the
// ordered per-platform list `startPush` selects from (see push-notifications.ts).
import type { DeviceChannel } from '@faufil/domain'

export interface PushProviderHandlers {
	// A fresh or renewed address (UnifiedPush endpoint, APNs token, …) — register it.
	onAddress(address: string): void
	// The previously obtained address is no longer valid (distributor uninstalled,
	// subscription expired) — deregister it.
	onAddressRevoked(): void
	// A push arrived, raw and unparsed. APNs calls this in the foreground only: otherwise iOS
	// renders the alert itself from the payload's loc-keys (see the server's `apns-transport`).
	onMessage(raw: string): void
}

export interface PushProvider {
	readonly channel: DeviceChannel
	// Whether this transport is actually usable on this device right now (native module
	// linked, distributor/OS prerequisite present) — read fresh, never cached, since it can
	// change across app launches (a distributor installed or removed).
	isAvailable(): boolean
	// Wire the handlers to this provider's native seam and kick off registration. Called at
	// most once per app session, only for the provider `startPush` selects — never for a
	// provider that loses out to an earlier one in the list, or whose channel the server
	// doesn't announce.
	start(handlers: PushProviderHandlers): void
}
