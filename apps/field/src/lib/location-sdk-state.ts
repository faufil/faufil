import type { LocationSdkState } from './location/types'

// How the SDK's state reads on screen. Pure, so the three cases that used to be
// indistinguishable can be tested without a device.
//
// When nothing arrives, "the SDK is stopped", "it is running but believes itself
// stationary" and "it emits but the send fails" are three different bugs. The first two
// are answered here; the third is what the rest of the diagnostics section covers.

export type SdkStateLabel =
	// No diagnostics on this provider (foreground-only) — say so rather than render a
	// blank or invent a state.
	| { kind: 'unsupported' }
	// Not read yet, or the read failed.
	| { kind: 'unknown' }
	| { kind: 'stopped' }
	| { kind: 'stationary' }
	| { kind: 'moving' }

export function describeSdkState(
	state: LocationSdkState | null | undefined,
	options: { supported: boolean },
): SdkStateLabel {
	if (!options.supported) return { kind: 'unsupported' }
	if (!state) return { kind: 'unknown' }
	// Stopped outranks the motion flag: a stale `isMoving` on a stopped SDK would
	// otherwise read as "moving", which is exactly the false reassurance this screen
	// exists to remove.
	if (!state.enabled) return { kind: 'stopped' }
	return state.isMoving ? { kind: 'moving' } : { kind: 'stationary' }
}

export function sdkStateMessageKey(label: SdkStateLabel): string {
	switch (label.kind) {
		case 'unsupported':
			return 'field.profile.sdkStateUnsupported'
		case 'stopped':
			return 'field.profile.sdkStateStopped'
		case 'stationary':
			return 'field.profile.sdkStateStationary'
		case 'moving':
			return 'field.profile.sdkStateMoving'
		default:
			return 'field.profile.sdkStateUnknown'
	}
}

// The toggle is only meaningful where the SDK can actually be forced, and only once we
// know whether it is already moving.
export function canForceMoving(options: { supported: boolean }): boolean {
	return options.supported
}
