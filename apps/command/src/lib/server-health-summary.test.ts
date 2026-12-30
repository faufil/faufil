import { describe, expect, it } from 'vitest'

import { type CurrentLoad, type HealthInput, serverHealthSummary } from './server-health-summary'

const GB = 1_000_000_000
const gauge = (used: number, total: number) => ({
	usedBytes: used * GB,
	totalBytes: total * GB,
	percent: (used / total) * 100,
})

function current(overrides: Partial<CurrentLoad> = {}): CurrentLoad {
	return {
		cpu: { coresUsed: 1.6, cores: 4, percent: 40 },
		memory: gauge(5, 16),
		disks: { '/': gauge(62, 200) },
		network: null,
		...overrides,
	}
}

function input(overrides: Partial<HealthInput> = {}): HealthInput {
	return {
		configured: true,
		current: current(),
		lastMeasuredAt: '2026-12-25T10:00:00.000Z',
		diskDaysUntilFull: { '/': 210 },
		...overrides,
	}
}

// The sentence at the top of Santé.
describe('serverHealthSummary', () => {
	it('says all is well, with the days left on the disk', () => {
		expect(serverHealthSummary(input())).toEqual({ kind: 'ok', diskDays: 210 })
	})

	it('says all is well without a forecast when the disk does not grow', () => {
		expect(serverHealthSummary(input({ diskDaysUntilFull: { '/': null } }))).toEqual({
			kind: 'ok',
			diskDays: null,
		})
	})

	it('names the first resource over its threshold, alert before warning', () => {
		const summary = serverHealthSummary(
			input({ current: current({ memory: gauge(14, 16), disks: { '/': gauge(190, 200) } }) }),
		)
		expect(summary).toEqual({ kind: 'load', resource: 'disk', level: 'alert', percent: 95 })
	})

	it('names a disk that fills within 30 days', () => {
		expect(serverHealthSummary(input({ diskDaysUntilFull: { '/': 12.4, '/data': 80 } }))).toEqual({
			kind: 'diskFullSoon',
			diskDays: 12,
		})
	})

	it('says since when nothing came once the collection stopped', () => {
		expect(serverHealthSummary(input({ current: null }))).toEqual({
			kind: 'stale',
			since: '2026-12-25T10:00:00.000Z',
		})
	})

	it('has nothing to say without collection', () => {
		expect(serverHealthSummary(input({ configured: false }))).toBeNull()
	})
})
