import type { DeviceChannel } from '@faufil/domain'

// The push pipeline's own live state, read by the Diagnostic
// screen the same way `locationProvider.diagnostics` exposes the location SDK's: a
// `readState`/`onStateChange` pair over module state, since `startPush` runs once at mount,
// outside of and long before any screen that might want to show its outcome.
export type PushDiagnosticsState =
	// No provider in the platform's ordered list reports itself available on this device.
	| { status: 'no-provider-available'; channel: null }
	// A provider is available, but the server doesn't announce its channel.
	| { status: 'channel-not-announced'; channel: DeviceChannel }
	// A provider was selected and asked to start; no address obtained yet.
	| { status: 'awaiting-permission'; channel: DeviceChannel }
	// An address was obtained and registered with the device registry.
	| { status: 'registered'; channel: DeviceChannel; addressPreview: string }
	// Something in the pipeline (permission, registration, deregistration) threw.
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

// The i18n key for a state's headline message — a pure mapping so the "which key for which
// status" logic is testable without rendering the screen (same precedent as
// `location-sdk-state.ts`'s `sdkStateMessageKey`).
export function pushDiagnosticsMessageKey(state: PushDiagnosticsState): string {
	switch (state.status) {
		case 'no-provider-available':
			return 'field.profile.pushStateNoProvider'
		case 'channel-not-announced':
			return 'field.profile.pushStateNotAnnounced'
		case 'awaiting-permission':
			return 'field.profile.pushStateAwaitingPermission'
		case 'registered':
			return 'field.profile.pushStateRegistered'
		case 'error':
			return 'field.profile.pushStateError'
	}
}
