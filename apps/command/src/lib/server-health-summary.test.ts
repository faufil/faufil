import { describe, expect, it } from 'vitest'

import { type HealthInput, serverHealthSummary } from './server-health-summary'

const GB = 1_000_000_000

function point(overrides: Partial<HealthInput['points'][number]> = {}) {
	return {
		at: '2026-12-25T10:00:00.000Z',
		disks: { '/': { usedBytes: 62 * GB, totalBytes: 200 * GB } },
		memUsedBytes: 5 * GB,
		memTotalBytes: 16 * GB,
		cpuCoresUsed: 0.8,
		cpuCores: 4,
		netRxBytesPerSec: 1_200_000,
		netTxBytesPerSec: 400_000,
		...overrides,
	}
}

function input(overrides: Partial<HealthInput> = {}): HealthInput {
	return {
		configured: true,
		networkCapacityMbps: null,
		points: [point()],
		diskDaysUntilFull: { '/': 210 },
		...overrides,
	}
}

// (mockup admin-11) — the sentence at the top of Serveur, Santé.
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
			input({
				points: [
					point({
						memUsedBytes: 14 * GB, // 87.5 %: warning
						disks: { '/': { usedBytes: 190 * GB, totalBytes: 200 * GB } }, // 95 %: alert
					}),
				],
			}),
		)
		expect(summary).toEqual({ kind: 'load', resource: 'disk', percent: 95 })
	})

	it('names a disk that fills within 30 days', () => {
		expect(serverHealthSummary(input({ diskDaysUntilFull: { '/': 12.4, '/data': 80 } }))).toEqual({
			kind: 'diskFullSoon',
			diskDays: 12,
		})
	})

	it('has nothing to say without collection or without points', () => {
		expect(serverHealthSummary(input({ configured: false }))).toBeNull()
		expect(serverHealthSummary(input({ points: [] }))).toBeNull()
	})
})
