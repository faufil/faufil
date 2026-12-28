import type { DeviceInfo } from './device-info'

// What App Terrain tells the device registry about itself.
//
// These three values already existed on the client and were already sent to the server —
// but only when a tester submitted feedback, which most never do. There was therefore no
// durable, per-Tracker record of them anywhere, which is what left Supervision terrain
// unable to answer "what is this person actually running?".
//
// Pure and separate from `usePushNotifications` so the one part with real decisions in it
// — what counts as "no value" — is testable without a native push distributor.

export interface DeviceRegistrationDeviceFields {
	osVersion: string | null
	appVersion: string | null
	deviceModel: string | null
}

// `getAppVersionValue()` is a *display* helper: it returns the em-dash placeholder when
// the native module is missing, because that is what the Profile screen should show. Sent
// to the server, '—' would be a lie — a stored value that means "unknown" while looking
// like data, and the Supervision page would print a dash it cannot distinguish from a real
// version. Anything blank or placeholder-shaped becomes a real null here, and null is what
// the server leaves untouched rather than writing.
const PLACEHOLDER_VALUES = new Set(['—', '-', '', 'undefined', 'null'])

function normalize(value: string | null | undefined): string | null {
	if (value === null || value === undefined) return null
	const trimmed = value.trim()
	return PLACEHOLDER_VALUES.has(trimmed) ? null : trimmed
}

// `deviceInfo` is nullable on purpose: `getDeviceInfo()` never throws, but its callers
// wrap it in `.catch(() => null)` and registration must not be blocked by a device-info
// read that went wrong. A device that can only say "I am an Android" still needs to
// register for push.
export function buildDeviceRegistrationFields(
	deviceInfo: DeviceInfo | null,
	appVersionValue: string | null,
): DeviceRegistrationDeviceFields {
	return {
		osVersion: normalize(deviceInfo?.osVersion),
		appVersion: normalize(appVersionValue),
		deviceModel: normalize(deviceInfo?.deviceModel),
	}
}
