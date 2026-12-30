// Tracker freshness + status derivation. The
// raw thresholds live server-side only; the client receives the resolved tier/status, never
// the seconds, so an operator can't reverse-engineer them. Pure functions so the
// derivation is unit-testable and shared between the Instance-Manager freshness map
// and the Organization Tracker registry.

import { serverConfig } from '@faufil/domain'

export type FreshnessTier = 'fresh' | 'warning' | 'silent'

// A tracker that has never reported (no `lastSeenAt`) reads as `silent` — the same bucket a
// gone-silent one lands in, which is what an operator scanning for problems wants surfaced.
export function freshnessTier(
	lastReceivedAt: Date | null,
	nowMs: number,
	warningSeconds: number,
	silentSeconds: number,
): FreshnessTier {
	if (!lastReceivedAt) return 'silent'
	const ageSeconds = (nowMs - lastReceivedAt.getTime()) / 1000
	if (ageSeconds >= silentSeconds) return 'silent'
	if (ageSeconds >= warningSeconds) return 'warning'
	return 'fresh'
}

// Defaults (60s / 300s, 24h lookback, 20% battery) live with the variables in
// `@faufil/domain`'s server-config.
// `instanceAdmin.listTrackerFreshness`'s cross-Operation "latest frame per
// Tracker" query had no WHERE clause at all: a `DISTINCT ON` spanning every Tracker
// that ever reported, on a hypertable growing without bound, polled every 15s. Bounding
// it to a lookback window turns that into a cheap ranged Index Scan instead of a scan
// of full history, while staying generous enough that a Tracker silent for anywhere
// close to the `silentSeconds` threshold above still shows its real last-known position
// rather than reading as "never seen" — the two only look the same once a Tracker has
// been silent for the *whole* lookback window, far past what "muet" already means.
// A device below this battery percentage reads as "batterie faible". Configurable via
// FAUFIL_TRACKER_LOW_BATTERY_PERCENT, same posture as the freshness thresholds.

export interface TrackerFreshnessConfig {
	warningSeconds: number
	silentSeconds: number
	lowBatteryPercent: number
	lookbackSeconds: number
}

// Thresholds come from the single server config; defaults live there.
export function readTrackerFreshnessConfig(): TrackerFreshnessConfig {
	return { ...serverConfig().tracker }
}

// The displayed status of an Organization Tracker (§2.6). `lost` = no frame
// past the silent threshold (or never seen); `low_battery` = below the battery threshold;
// `warning` = the mild freshness tier; `active` otherwise.
export type OrganizationTrackerStatus = 'active' | 'warning' | 'lost' | 'low_battery'

// Precedence: lost-of-sight wins (a silent device's battery reading is itself stale), then
// low battery, then the warning freshness tier, then active.
export function deriveOrganizationTrackerStatus(input: {
	lastSeenAt: Date | null
	lastBatteryLevel: number | null
	nowMs: number
	config: TrackerFreshnessConfig
}): OrganizationTrackerStatus {
	const tier = freshnessTier(
		input.lastSeenAt,
		input.nowMs,
		input.config.warningSeconds,
		input.config.silentSeconds,
	)
	if (tier === 'silent') return 'lost'
	if (input.lastBatteryLevel !== null && input.lastBatteryLevel < input.config.lowBatteryPercent) {
		return 'low_battery'
	}
	if (tier === 'warning') return 'warning'
	return 'active'
}
