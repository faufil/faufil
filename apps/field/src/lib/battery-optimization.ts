import type { BatteryOptimizationStatus } from './location/types'

// Whether to offer the Android "ignore battery optimizations" exemption at all.
// Pure, so the four reasons to stay quiet can be pinned without an Android device (three
// of them are unreachable on a simulator by construction).
//
// This is a *last resort* action, not a nag: the SDK vendor is explicit that the plugin
// performs normally with battery optimizations in most cases and that the exemption makes
// the app consume much more power. Every branch below therefore defaults to hiding it —
// only a device that is genuinely un-exempted, capable of the settings screen, and has
// never been sent there gets the offer.

export function shouldOfferBatteryOptimizationExemption(
	status: BatteryOptimizationStatus | null | undefined,
): boolean {
	// Not read yet, or a provider with no such API at all (the foreground-only fallback,
	// and iOS, which has no equivalent concept).
	if (!status) return false
	// The device has no such settings screen (vendor/model dependent).
	if (!status.available) return false
	// Already exempted — nothing left to ask for.
	if (status.exempt) return false
	// Already sent to the system screen once and still not exempted: the tester saw it and
	// declined (or the OS refused). Re-proposing on every visit to this screen is exactly
	// the loop the SDK persists `seen`/`lastSeenAt` to prevent.
	if (status.seen) return false
	return true
}
