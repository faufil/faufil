import type { DeviceChannel } from '@faufil/domain'

// The push pipeline's live state for the Diagnostic screen, like `locationProvider.diagnostics`:
// a read/onChange pair over module state, since `startPush` runs at mount, outside any screen.
export type PushDiagnosticsState =
	// No provider in the platform's ordered list reports itself available on this device.
	| { status: 'no-provider-available'; channel: null }
	// A provider is available, but the server doesn't announce its channel.
	| { status: 'channel-not-announced'; channel: DeviceChannel }
	// Registration started (channels, then an address); nothing has failed yet.
	| { status: 'registering'; channel: DeviceChannel | null }
	// A step failed (server unreachable, token refused, `device.register`); retried.
	| { status: 'retrying'; channel: DeviceChannel | null; message: string }
	| { status: 'registered'; channel: DeviceChannel; addressPreview: string }
	// Something outside the retried steps threw (channel setup, deregistration, display).
	| { status: 'error'; channel: DeviceChannel | null; message: string }

const initialState: PushDiagnosticsState = { status: 'no-provider-available', channel: null }

let state: PushDiagnosticsState = initialState
const listeners = new Set<(state: PushDiagnosticsState) => void>()

export function getPushDiagnosticsState(): PushDiagnosticsState {
	return state
}

export function setPushDiagnosticsState(next: PushDiagnosticsState): void {
	state = next
	for (const listener of listeners) listener(state)
}

export function onPushDiagnosticsStateChange(
	handler: (state: PushDiagnosticsState) => void,
): () => void {
	listeners.add(handler)
	return () => listeners.delete(handler)
}

// Test-only: module state otherwise leaks between tests that call `startPush` repeatedly.
export function resetPushDiagnosticsStateForTests(): void {
	state = initialState
}

// The i18n key for a state's headline message, testable without rendering the screen (same
// precedent as `location-sdk-state.ts`'s `sdkStateMessageKey`).
export function pushDiagnosticsMessageKey(state: PushDiagnosticsState): string {
	switch (state.status) {
		case 'no-provider-available':
			return 'field.profile.pushStateNoProvider'
		case 'channel-not-announced':
			return 'field.profile.pushStateNotAnnounced'
		case 'registering':
			return 'field.profile.pushStateRegistering'
		case 'retrying':
			return 'field.profile.pushStateRetrying'
		case 'registered':
			return 'field.profile.pushStateRegistered'
		case 'error':
			return 'field.profile.pushStateError'
	}
}
