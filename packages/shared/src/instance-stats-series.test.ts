import { describe, expect, it } from 'vitest'

import {
	computeCumulativeCreatedSeries,
	computeMaxDailySeries,
	countCreatedSince,
} from './instance-stats-series'

// `now` sits mid-day on purpose (not midnight): the window must still bucket by
// UTC day, not by a 24h-from-now sliding clock.
const NOW = new Date('2026-09-17T14:30:00.000Z')

describe('computeCumulativeCreatedSeries', () => {
	it('returns 30 points, oldest day first, ending on the day of `now`', () => {
		const series = computeCumulativeCreatedSeries([], NOW, 30)
		expect(series).toHaveLength(30)
		expect(series[0]?.date).toBe('2026-08-19')
		expect(series[29]?.date).toBe('2026-09-17')
	})

	it('is complete from the first displayed day: a row created before the window still counts', () => {
		const rows = [{ createdAt: new Date('2020-01-01T00:00:00.000Z') }]
		const series = computeCumulativeCreatedSeries(rows, NOW, 30)
		expect(series[0]?.value).toBe(1)
		expect(series[29]?.value).toBe(1)
	})

	it('carries a day with no new creation forward rather than dropping it', () => {
		const rows = [{ createdAt: new Date('2026-09-01T10:00:00.000Z') }]
		const series = computeCumulativeCreatedSeries(rows, NOW, 30)
		const day31 = series.find((point) => point.date === '2026-08-31')
		const day01 = series.find((point) => point.date === '2026-09-01')
		const day02 = series.find((point) => point.date === '2026-09-02')
		expect(day31?.value).toBe(0)
		expect(day01?.value).toBe(1)
		expect(day02?.value).toBe(1)
	})

	it('honours the day boundary exactly: a row at the next day’s 00:00:00.000Z is not counted on the prior day', () => {
		const rows = [{ createdAt: new Date('2026-09-02T00:00:00.000Z') }]
		const series = computeCumulativeCreatedSeries(rows, NOW, 30)
		const day01 = series.find((point) => point.date === '2026-09-01')
		const day02 = series.find((point) => point.date === '2026-09-02')
		expect(day01?.value).toBe(0)
		expect(day02?.value).toBe(1)
	})

	it('counts a row landing on the very last millisecond of the window’s final day', () => {
		const rows = [{ createdAt: new Date('2026-09-17T23:59:59.999Z') }]
		const series = computeCumulativeCreatedSeries(rows, NOW, 30)
		expect(series[29]?.value).toBe(1)
	})
})

describe('countCreatedSince', () => {
	it('counts creations strictly within the trailing window', () => {
		const rows = [
			{ createdAt: new Date(NOW.getTime() - 29 * 24 * 60 * 60 * 1000) }, // inside
			{ createdAt: new Date(NOW.getTime() - 30 * 24 * 60 * 60 * 1000) }, // exactly at the boundary, inside
			{ createdAt: new Date(NOW.getTime() - 31 * 24 * 60 * 60 * 1000) }, // outside
		]
		expect(countCreatedSince(rows, NOW, 30)).toBe(2)
	})

	it('returns 0 on an empty set', () => {
		expect(countCreatedSince([], NOW, 30)).toBe(0)
	})
})

describe('computeMaxDailySeries', () => {
	it('takes the maximum of same-day snapshots', () => {
		const snapshots = [
			{ capturedAt: new Date('2026-09-17T01:00:00.000Z'), value: 5 },
			{ capturedAt: new Date('2026-09-17T13:00:00.000Z'), value: 31 },
			{ capturedAt: new Date('2026-09-17T20:00:00.000Z'), value: 12 },
		]
		const series = computeMaxDailySeries(snapshots, NOW, 30)
		expect(series[29]?.value).toBe(31)
	})

	it('leaves a day with no snapshot as null, never an invented zero', () => {
		const snapshots = [{ capturedAt: new Date('2026-09-17T01:00:00.000Z'), value: 5 }]
		const series = computeMaxDailySeries(snapshots, NOW, 30)
		const emptyDay = series.find((point) => point.date === '2026-09-10')
		expect(emptyDay?.value).toBeNull()
	})
})
