// What a Tracker's phone runs, as the line under a replay's title:
// « Pixel 9a, Android 16 · Faufil 1.64 ». The registry's `platform` is NOT NULL; the other
// three are nullable by design, and a blank value carries no information either.

// Where the values came from: the push registry, or the last diagnostic-log upload.
export type TrackerDeviceSource = 'device-registration' | 'diagnostic-log'

export interface TrackerDevice {
	platform: string
	osVersion: string | null
	appVersion: string | null
	deviceModel: string | null
	source?: TrackerDeviceSource
}

const PLATFORM_NAME: Record<string, string> = { android: 'Android', ios: 'iOS' }

function present(value: string | null | undefined): string | null {
	const trimmed = value?.trim()
	return trimmed ? trimmed : null
}

/** Null when nothing is known about the phone: the line is then left out. */
export function deviceLine(
	device: TrackerDevice | null | undefined,
	appVersion: (version: string) => string,
): string | null {
	if (!device) return null
	const platform = present(device.platform)
	const os = [platform ? (PLATFORM_NAME[platform] ?? platform) : null, present(device.osVersion)]
		.filter(Boolean)
		.join(' ')
	const phone = [present(device.deviceModel), os].filter(Boolean).join(', ')
	const version = present(device.appVersion)
	return [phone, version ? appVersion(version) : null].filter(Boolean).join(' · ') || null
}
