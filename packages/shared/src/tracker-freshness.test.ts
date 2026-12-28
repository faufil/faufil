import { describe, expect, it } from 'vitest'

import {
	type TrackerFreshnessConfig,
	deriveOrganizationTrackerStatus,
	freshnessTier,
} from './tracker-freshness'

const NOW = new Date('2026-01-01T12:00:00Z').getTime()
const config: TrackerFreshnessConfig = {
	warningSeconds: 60,
	silentSeconds: 300,
	lowBatteryPercent: 20,
	lookbackSeconds: 86400,
}
const secondsAgo = (s: number) => new Date(NOW - s * 1000)

describe('freshnessTier', () => {
	it('buckets by age against the warning/silent thresholds', () => {
		expect(freshnessTier(secondsAgo(10), NOW, 60, 300)).toBe('fresh')
		expect(freshnessTier(secondsAgo(60), NOW, 60, 300)).toBe('warning')
		expect(freshnessTier(secondsAgo(299), NOW, 60, 300)).toBe('warning')
		expect(freshnessTier(secondsAgo(300), NOW, 60, 300)).toBe('silent')
	})

	it('treats a never-seen tracker as silent', () => {
		expect(freshnessTier(null, NOW, 60, 300)).toBe('silent')
	})
})

describe('deriveOrganizationTrackerStatus', () => {
	it('is active when fresh and well-charged', () => {
		expect(
			deriveOrganizationTrackerStatus({
				lastSeenAt: secondsAgo(10),
				lastBatteryLevel: 80,
				nowMs: NOW,
				config,
			}),
		).toBe('active')
	})

	it('is lost past the silent threshold, and when never seen', () => {
		expect(
			deriveOrganizationTrackerStatus({
				lastSeenAt: secondsAgo(600),
				lastBatteryLevel: 80,
				nowMs: NOW,
				config,
			}),
		).toBe('lost')
		expect(
			deriveOrganizationTrackerStatus({
				lastSeenAt: null,
				lastBatteryLevel: 80,
				nowMs: NOW,
				config,
			}),
		).toBe('lost')
	})

	it('is low_battery when fresh but below the battery threshold', () => {
		expect(
			deriveOrganizationTrackerStatus({
				lastSeenAt: secondsAgo(10),
				lastBatteryLevel: 15,
				nowMs: NOW,
				config,
			}),
		).toBe('low_battery')
	})

	it('lets lost-of-sight win over a low battery (a silent device battery is itself stale)', () => {
		expect(
			deriveOrganizationTrackerStatus({
				lastSeenAt: secondsAgo(600),
				lastBatteryLevel: 5,
				nowMs: NOW,
				config,
			}),
		).toBe('lost')
	})

	it('surfaces the mild warning freshness tier when battery is fine', () => {
		expect(
			deriveOrganizationTrackerStatus({
				lastSeenAt: secondsAgo(120),
				lastBatteryLevel: 90,
				nowMs: NOW,
				config,
			}),
		).toBe('warning')
	})

	it('ignores a null battery level (unknown, not low)', () => {
		expect(
			deriveOrganizationTrackerStatus({
				lastSeenAt: secondsAgo(10),
				lastBatteryLevel: null,
				nowMs: NOW,
				config,
			}),
		).toBe('active')
	})
})
