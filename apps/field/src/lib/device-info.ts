import { NativeModules, Platform } from 'react-native'

import type { FeedbackPlatform } from '@faufil/domain'

// The structured device context a Field feedback submission carries (the first
// tier). Modelled on `app-version.ts`: read the RNDeviceInfo *native module* off the
// NativeModules registry DIRECTLY, never `import DeviceInfo from 'react-native-device-info'`.
//
// Why not the library (the same saga as app-version.ts): its entrypoint runs a top-level
// `if (!RNDeviceInfo) throw …` the moment it is *required*, and under the New
// Architecture (Bridgeless) Metro routes that require-time throw through
// `global.ErrorUtils.reportFatalError` before the caller's try/catch can see it — the
// app red-screens. Reading `NativeModules.RNDeviceInfo` never evaluates that throwing
// module: an absent native module (autolinking dropped it, or a stale native build) is
// simply `null` on the registry, which we degrade to `null` fields. Opening the feedback
// form must never crash.
//
// Kept in its own module (no ProfileScreen dependency graph pulled in) so it can be unit
// tested with only NativeModules mocked, mirroring `app-version.test.ts`.

export interface DeviceInfo {
	// The OS. Derived from `Platform.OS` (always reliable, needs no native module) — this
	// is the field that decides `ios` vs `android`, so it must not depend on the module.
	platform: FeedbackPlatform
	// The OS version as a clean release number (`14`, `17.5`) from the native
	// `systemVersion` constant — deliberately NOT `Platform.Version`, which on Android is
	// the API level (`34`), the old `"android 34"` bug this replaces. Null if unavailable.
	osVersion: string | null
	// A readable hardware model name (`Pixel 9a`) from the native `model` constant. Null
	// if unavailable.
	deviceModel: string | null
	// A persistent per-device identifier from the native `getUniqueId()` — async on the
	// lib, so this whole read is async. Falls back to a `uniqueId` constant, else null.
	deviceId: string | null
}

// The subset of the RNDeviceInfo native module we read. Everything is optional: an older
// bridge exposes constants as direct properties, a current one via getConstants(); the
// unique id is an async method (with a sync-constant fallback on some platforms).
interface RNDeviceInfoModule {
	getConstants?: () => RNDeviceInfoConstants
	getUniqueId?: () => Promise<string> | string
	uniqueId?: string
}

interface RNDeviceInfoConstants {
	systemVersion?: string
	model?: string
	uniqueId?: string
}

// `Platform.OS` is `'ios' | 'android' | 'windows' | 'macos' | 'web'`; on the Field app it
// is only ever the two mobile OSs, but narrow defensively to the feedback platform set.
function resolvePlatform(): FeedbackPlatform {
	return Platform.OS === 'ios' ? 'ios' : 'android'
}

function readModule(): RNDeviceInfoModule | null {
	const mod = NativeModules.RNDeviceInfo as RNDeviceInfoModule | null | undefined
	if (!mod) return null
	return mod
}

function readConstants(mod: RNDeviceInfoModule): RNDeviceInfoConstants {
	return typeof mod.getConstants === 'function' ? mod.getConstants() : mod
}

// Capture the structured device context for a feedback submission. Never throws and never
// leaves the app in a bad state: any missing module or throwing getter degrades that field
// to `null` (or, for `platform`, to the always-available `Platform.OS`).
export async function getDeviceInfo(): Promise<DeviceInfo> {
	const platform = resolvePlatform()
	const info: DeviceInfo = { platform, osVersion: null, deviceModel: null, deviceId: null }

	let mod: RNDeviceInfoModule | null
	try {
		mod = readModule()
	} catch (error) {
		console.warn('[device-info] RNDeviceInfo unavailable', error)
		return info
	}
	if (!mod) return info

	try {
		const constants = readConstants(mod)
		info.osVersion = constants?.systemVersion ?? null
		info.deviceModel = constants?.model ?? null
		// getUniqueId is async on the lib; await it, degrading to the sync constant then null.
		if (typeof mod.getUniqueId === 'function') {
			info.deviceId = (await mod.getUniqueId()) ?? constants?.uniqueId ?? mod.uniqueId ?? null
		} else {
			info.deviceId = constants?.uniqueId ?? mod.uniqueId ?? null
		}
	} catch (error) {
		console.warn('[device-info] reading RNDeviceInfo failed', error)
	}

	return info
}
