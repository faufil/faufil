import { describe, expect, it } from 'vitest'

import {
	getPresenceTier,
	minutesSince,
	presenceCompactLabel,
	presenceLabel,
	showPresenceChip,
} from './presence'

// A fake `t` that echoes the key, appending whatever was interpolated, so assertions
// check which branch (and value) was chosen without pulling in i18n. The stale
// label now interpolates a pre-formatted `age` (« 5 min », « 2 h », « 3 j ») instead of a
// raw minute count, and the formatter it goes through is itself a `t` caller, so the
// count-bearing duration keys echo too.
const t = (key: string, options?: Record<string, unknown>): string => {
	if (options && 'age' in options) return `${key}:${options.age}`
	if (options && 'count' in options) return `${key}:${options.count}`
	return key
}

describe('getPresenceTier', () => {
	it('is fresh within the 2-minute window, stale beyond it, unknown without a timestamp', () => {
		expect(getPresenceTier(new Date())).toBe('fresh')
		expect(getPresenceTier(new Date(Date.now() - 3 * 60_000))).toBe('stale')
		expect(getPresenceTier(null)).toBe('unknown')
		expect(getPresenceTier(undefined)).toBe('unknown')
	})
})

describe('minutesSince', () => {
	it('floors the elapsed minutes and never goes negative', () => {
		expect(minutesSince(new Date(Date.now() - 5 * 60_000))).toBe(5)
		expect(minutesSince(new Date(Date.now() + 60_000))).toBe(0)
	})
})

describe('presenceLabel', () => {
	it('shows the "online" label for a fresh tier', () => {
		expect(presenceLabel(t, 'fresh', new Date())).toBe('workspace.presence.online')
	})

	it('shows "received N min ago" for a stale tier, carrying the age since capture', () => {
		expect(presenceLabel(t, 'stale', new Date(Date.now() - 5 * 60_000))).toBe(
			'workspace.presence.staleSince:common.duration.minutes:5',
		)
	})

	// The reason this ticket exists: a day-old position used to read « il y a
	// 1447 min » here.
	it('escalates a long-stale position past minutes', () => {
		expect(presenceLabel(t, 'stale', new Date(Date.now() - 3 * 3_600_000))).toBe(
			'workspace.presence.staleSince:common.duration.hours:3',
		)
		expect(presenceLabel(t, 'stale', new Date(Date.now() - 26 * 3_600_000))).toBe(
			'workspace.presence.staleSince:common.duration.days:1',
		)
	})

	it('shows the "never" label for an unknown tier (no capture)', () => {
		expect(presenceLabel(t, 'unknown', null)).toBe('workspace.presence.never')
		expect(presenceLabel(t, 'unknown', undefined)).toBe('workspace.presence.never')
	})

	it('falls back to "never" for a stale tier with no timestamp (defensive)', () => {
		expect(presenceLabel(t, 'stale', null)).toBe('workspace.presence.never')
	})
})

describe('presenceCompactLabel', () => {
	it('shows the online label for a fresh position', () => {
		expect(presenceCompactLabel(t, 'fresh', new Date())).toBe('workspace.presence.online')
	})

	it('shows only the compact escalating age for a stale position (the tooltip carries the full phrase)', () => {
		expect(presenceCompactLabel(t, 'stale', new Date(Date.now() - 13 * 60_000))).toBe(
			'common.duration.minutes:13',
		)
		expect(presenceCompactLabel(t, 'stale', new Date(Date.now() - 2 * 3_600_000))).toBe(
			'common.duration.hours:2',
		)
		expect(presenceCompactLabel(t, 'stale', new Date(Date.now() - 3 * 86_400_000))).toBe(
			'common.duration.days:3',
		)
	})

	it('shows the short "never" label when there is no capture', () => {
		expect(presenceCompactLabel(t, 'unknown', null)).toBe('workspace.presence.neverShort')
		expect(presenceCompactLabel(t, 'stale', null)).toBe('workspace.presence.neverShort')
	})
})

// The freshness chip is redundant with the presence dot for a fresh Moyen
// (both would say "online"); it earns its ~62px only once there's an age (or a
// "never") to actually read.
describe('showPresenceChip', () => {
	it('hides the chip for a fresh tier (the presence dot already says it)', () => {
		expect(showPresenceChip('fresh')).toBe(false)
	})

	it('shows the chip for a stale tier (there is an age to read)', () => {
		expect(showPresenceChip('stale')).toBe(true)
	})

	it('shows the chip for an unknown tier ("never")', () => {
		expect(showPresenceChip('unknown')).toBe(true)
	})
})
