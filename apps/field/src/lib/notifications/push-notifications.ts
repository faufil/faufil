import type { DeviceChannel } from '@faufil/domain'

// The single orchestrator every platform's ordered `PushProvider`
// list runs through. It selects the first provider both available on the device and
// announced by the server (`device.pushChannels`), and owns everything downstream:
// registration, renewal, deregistration, message parsing, the `silent-refresh` filter and
// dedup. A plain function over injected deps, unit-testable with fake providers.
import {
	type PushRegistration,
	clearPushRegistration,
	loadPushRegistration,
	persistPushRegistration,
} from './device-address'
import { setPushDiagnosticsState } from './push-diagnostics'
import { type PushMessageDeps, handlePushMessage } from './push-message'
import type { PushProvider } from './push-provider'
import { selectProvider } from './select-provider'

export interface StartPushDeps {
	// This platform's providers, in preference order (Android: UnifiedPush, then FCM). The first one both available on the device and
	// present in `announcedChannels` is selected; the rest are never started.
	providers: PushProvider[]
	// The channels this deployment can actually deliver on (`device.pushChannels`) — a
	// provider whose channel isn't announced is skipped even if it's available on the device.
	announcedChannels: DeviceChannel[]
	// Ensure the Android channel exists + the OS notification permission is granted. Run
	// only once a provider is actually selected — never for an unselected/unavailable one.
	ensureChannelAndPermission: () => Promise<unknown>
	// Register a fresh or renewed address (→ trpc `device.register`, platform + describe
	// fields filled in by the caller's closure — the orchestrator itself is platform-agnostic).
	registerAddress: (registration: PushRegistration) => Promise<unknown>
	// Drop a revoked or superseded address (→ trpc `device.deregister`).
	deregisterAddress: (address: string) => Promise<unknown>
	// Render a categorical notification (→ `displayFamilyNotification`).
	displayPush: PushMessageDeps['displayPush']
	translate: PushMessageDeps['translate']
	isSuppressed?: PushMessageDeps['isSuppressed']
	// The server's text for a notification (push-message.ts).
	fetchContent?: PushMessageDeps['fetchContent']
	language?: string
	onError?: (error: unknown) => void
}

function previewAddress(address: string): string {
	return address.length <= 12 ? address : `${address.slice(0, 12)}…`
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error)
}

// Wire the distributor callbacks and request an address. Call once on mount. A no-op when
// no provider is both available and announced: the app falls back to in-app/heartbeat.
export function startPush(deps: StartPushDeps): void {
	const { selected, firstAvailable } = selectProvider(deps.providers, deps.announcedChannels)

	if (!selected) {
		setPushDiagnosticsState(
			firstAvailable
				? { status: 'channel-not-announced', channel: firstAvailable.channel }
				: { status: 'no-provider-available', channel: null },
		)
		return
	}

	const channel = selected.channel
	const fail = (error: unknown) => {
		setPushDiagnosticsState({ status: 'error', channel, message: errorMessage(error) })
		deps.onError?.(error)
	}

	void (async () => {
		try {
			// The provider selected at this launch may differ from the one that last
			// registered — deregister the stale address *before* `start()`, not racing it:
			// `start()` can persist the new registration before the old deregister resolves,
			// and a late `clearPushRegistration()` would then wipe the fresh one.
			const last = await loadPushRegistration()
			if (last && last.channel !== channel) {
				await deps.deregisterAddress(last.address)
				await clearPushRegistration()
			}
		} catch (error) {
			fail(error)
		}

		setPushDiagnosticsState({ status: 'awaiting-permission', channel })
		void deps.ensureChannelAndPermission().catch(fail)

		selected.start({
			onAddress: (address) => {
				void persistPushRegistration({ channel, address })
					.then(() => deps.registerAddress({ channel, address }))
					.then(() =>
						setPushDiagnosticsState({
							status: 'registered',
							channel,
							addressPreview: previewAddress(address),
						}),
					)
					.catch(fail)
			},
			onAddressRevoked: () => {
				void loadPushRegistration()
					.then((last) => (last ? deps.deregisterAddress(last.address) : undefined))
					.then(() => clearPushRegistration())
					.then(() => setPushDiagnosticsState({ status: 'awaiting-permission', channel }))
					.catch(fail)
			},
			onMessage: (raw) => void handlePushMessage(raw, { ...deps, onError: fail }),
		})
	})()
}
