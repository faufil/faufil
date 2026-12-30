// The UnifiedPush distributor seam. Android push is delivered via a
// UnifiedPush distributor app (ntfy-android) that hands *this* app an endpoint URL and
// forwards incoming pushes. That distributor is a native module; this interface is the thin
// seam over it, kept distinct from the app-level `PushProvider` contract (push-provider.ts)
// so the native binding (the real connector) can be swapped in without touching the
// orchestrator.
//
// NOTE (device-QA): the concrete native distributor is NOT wired yet — a real UnifiedPush
// React Native connector (+ the AndroidManifest receiver for the distributor broadcasts) is
// the remaining on-device step. Until then `getUnifiedPushDistributor()` returns an
// unavailable stub, so `unifiedPushProvider` reports itself unavailable and `startPush`
// cleanly skips it, and the app still delivers via the in-app/heartbeat fallback
// (best-effort).
import type { PushProvider } from './push-provider'

export interface UnifiedPushDistributor {
	// Whether a native distributor is actually present (a UnifiedPush app installed AND the
	// native module linked). When false the orchestrator does nothing.
	isAvailable(): boolean
	// Ask the distributor to (re)issue an endpoint for this app instance.
	requestRegistration(instance: string): Promise<void>
	// The distributor delivered a new endpoint URL — send it to the device registry.
	onNewEndpoint(handler: (endpoint: string, instance: string) => void): void
	// A push arrived — raw bytes as a string (the signal-minimal JSON payload).
	onMessage(handler: (raw: string, instance: string) => void): void
	// The endpoint was revoked (distributor uninstalled / unregistered) — deregister it.
	onUnregistered(handler: (instance: string) => void): void
}

let warned = false

// The stub used until the native distributor is wired: reports unavailable and no-ops. Logs
// once so it's obvious in a dev build why no push endpoint was registered.
const unavailableDistributor: UnifiedPushDistributor = {
	isAvailable: () => false,
	async requestRegistration() {
		if (!warned) {
			warned = true
			console.warn(
				'[push] UnifiedPush native distributor not wired yet — Android push disabled, using in-app/heartbeat fallback.',
			)
		}
	},
	onNewEndpoint() {},
	onMessage() {},
	onUnregistered() {},
}

// The active distributor. Swapped for a real native-backed implementation once the
// UnifiedPush connector lands (device-QA step); every call site depends only on the seam.
export function getUnifiedPushDistributor(): UnifiedPushDistributor {
	return unavailableDistributor
}

// The `PushProvider` adapter over the distributor seam above:
// `startPush`'s ordered provider list only knows this shape, never `UnifiedPushDistributor`
// directly. `instance` is a fixed, single-session identifier (this app never runs more than
// one UnifiedPush registration at a time), not a value worth threading through as config.
export const unifiedPushProvider: PushProvider = {
	channel: 'unifiedpush',
	isAvailable: () => getUnifiedPushDistributor().isAvailable(),
	start(handlers) {
		const distributor = getUnifiedPushDistributor()
		distributor.onNewEndpoint((endpoint) => handlers.onAddress(endpoint))
		distributor.onUnregistered(() => handlers.onAddressRevoked())
		distributor.onMessage((raw) => handlers.onMessage(raw))
		distributor.requestRegistration('default').catch((error: unknown) => handlers.onError(error))
	},
	// The stub distributor holds no listener; the native connector will remove its own here.
	stop() {},
}
