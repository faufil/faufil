import type { DeviceChannel } from '@faufil/domain'

// The single orchestrator every platform's ordered `PushProvider` list runs through: asks the
// server which channels it delivers on, selects the first provider both available on the
// device and announced, then owns registration, renewal, deregistration, message parsing, the
// `silent-refresh` filter and dedup. The failed step is retried (push-session.ts). A plain
// function over injected deps, unit-testable with fake providers and a simulated clock.
import type { DiagnosticLogLevel } from '../diagnostic-log'
import type { PushRegistration } from './device-address'
import type { PushMessageDeps } from './push-message'
import type { PushProvider } from './push-provider'
import type { RetryTimers } from './push-retry'
import { PushSession } from './push-session'

export interface StartPushDeps {
	// This platform's providers, in preference order (Android: UnifiedPush, then FCM). The first one both available on the device and
	// announced by the server is selected; the rest are never started.
	providers: PushProvider[]
	// The channels this deployment can actually deliver on (→ trpc `device.pushChannels`). A
	// rejection is a failed attempt, retried; it never means "no channel".
	fetchAnnouncedChannels: () => Promise<DeviceChannel[]>
	// Ensure the Android channel exists + the OS notification permission is granted. Run
	// only once a provider is actually selected, never for an unselected/unavailable one.
	ensureChannelAndPermission: () => Promise<unknown>
	// Register a fresh or renewed address (→ trpc `device.register`, platform + describe
	// fields filled in by the caller's closure; the orchestrator itself is platform-agnostic).
	registerAddress: (registration: PushRegistration) => Promise<unknown>
	// Drop a revoked or superseded address (→ trpc `device.deregister`).
	deregisterAddress: (address: string) => Promise<unknown>
	// Render a categorical notification (→ `displayFamilyNotification`).
	displayPush: PushMessageDeps['displayPush']
	translate: PushMessageDeps['translate']
	isSuppressed?: PushMessageDeps['isSuppressed']
	operationOpened?: PushMessageDeps['operationOpened']
	fetchContent?: PushMessageDeps['fetchContent']
	language?: string
	// Calls `retryNow` when the network comes back or the app returns to the foreground.
	// Returns its own unsubscribe.
	subscribeToRetryTriggers?: (retryNow: () => void) => () => void
	timers?: RetryTimers
	log?: (level: DiagnosticLogLevel, message: string) => void
	// Errors outside the retried steps (channel setup, deregistration, a push not shown).
	onError?: (error: unknown) => void
}

// Start registration and wire the provider callbacks. Call on mount; call the returned
// function on unmount or sign-out, which stops every retry and listener. A no-op when no
// provider is both available and announced: the app falls back to in-app/heartbeat.
export function startPush(deps: StartPushDeps): () => void {
	const session = new PushSession(deps)
	session.start()
	return () => session.stop()
}
