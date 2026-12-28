import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
	computeMetricsPoint,
	extractRawReading,
	forecastDaysUntilFull,
	parseMountpoints,
	parsePrometheusText,
	periodUsesSnapshots,
} from './server-metrics'

const FIXTURE = readFileSync(join(__dirname, 'fixtures/node-exporter-sample.txt'), 'utf8')
const T0 = new Date('2026-12-18T10:00:00Z')
const T1 = new Date('2026-12-18T10:01:00Z')

describe('parsePrometheusText', () => {
	it('reads labelled and bare samples, skips comments and malformed lines', () => {
		const samples = parsePrometheusText(
			[
				'# HELP x y',
				'foo{a="1",b="x y"} 3.5',
				'bar 7 1700000000',
				'broken line',
				'nan_metric NaN',
			].join('\n'),
		)
		expect(samples).toEqual([
			{ name: 'foo', labels: { a: '1', b: 'x y' }, value: 3.5 },
			{ name: 'bar', labels: {}, value: 7 },
		])
	})
})

describe('extractRawReading', () => {
	it('extracts disk, memory, cpu and physical network from a real node-exporter excerpt', () => {
		const raw = extractRawReading(parsePrometheusText(FIXTURE), ['/', '/missing'], T0)
		expect(raw.disks).toEqual({
			'/': { usedBytes: 107374182400 - 42949672960, totalBytes: 107374182400 },
		})
		expect(raw.memTotalBytes).toBe(8e9)
		expect(raw.memAvailableBytes).toBe(6e9)
		expect(raw.swapUsedBytes).toBe(5e8)
		expect(raw.cpuCores).toBe(2)
		expect(raw.cpuBusySeconds).toBe(180)
		expect(raw.cpuIowaitSeconds).toBe(20)
		expect(raw.load1).toBe(0.75)
		// lo and veth* are excluded.
		expect(raw.netRxBytes).toBe(1_000_000)
		expect(raw.netTxBytes).toBe(400_000)
	})
})

describe('computeMetricsPoint', () => {
	const first = extractRawReading(parsePrometheusText(FIXTURE), ['/'], T0)

	it('has no rates without a previous reading, but keeps the absolute values', () => {
		const point = computeMetricsPoint(null, first)
		expect(point.cpuCoresUsed).toBeNull()
		expect(point.netRxBytesPerSec).toBeNull()
		expect(point.memUsedBytes).toBe(2e9)
	})

	it('converts two known readings into cpu and network rates', () => {
		const second = {
			...first,
			at: T1,
			cpuBusySeconds: (first.cpuBusySeconds ?? 0) + 60, // one core busy for 60 s
			cpuIowaitSeconds: (first.cpuIowaitSeconds ?? 0) + 6,
			cpuTotalSeconds: (first.cpuTotalSeconds ?? 0) + 120, // 2 cores x 60 s
			netRxBytes: (first.netRxBytes ?? 0) + 6_000_000,
			netTxBytes: (first.netTxBytes ?? 0) + 600_000,
		}
		const point = computeMetricsPoint(first, second)
		expect(point.cpuCoresUsed).toBeCloseTo(1)
		expect(point.cpuIowaitRatio).toBeCloseTo(0.05)
		expect(point.netRxBytesPerSec).toBeCloseTo(100_000)
		expect(point.netTxBytesPerSec).toBeCloseTo(10_000)
	})

	it('yields an empty point, not a negative rate, when a counter restarted', () => {
		const restarted = { ...first, at: T1, netRxBytes: 10, cpuBusySeconds: 1, cpuTotalSeconds: 5 }
		const point = computeMetricsPoint(first, restarted)
		expect(point.netRxBytesPerSec).toBeNull()
		expect(point.cpuCoresUsed).toBeNull()
		expect(point.cpuIowaitRatio).toBeNull()
	})
})

describe('forecastDaysUntilFull', () => {
	const day = (n: number) => new Date(T0.getTime() + n * 86_400_000)
	it('extrapolates a growing disk', () => {
		const days = forecastDaysUntilFull(
			[0, 1, 2, 3].map((n) => ({ at: day(n), usedBytes: 10 + n * 10 })),
			100,
		)
		expect(days).toBeCloseTo(6)
	})
	it('returns null for a flat or shrinking disk, or too few points', () => {
		expect(forecastDaysUntilFull([{ at: day(0), usedBytes: 5 }], 100)).toBeNull()
		expect(
			forecastDaysUntilFull(
				[
					{ at: day(0), usedBytes: 5 },
					{ at: day(1), usedBytes: 5 },
				],
				100,
			),
		).toBeNull()
		expect(
			forecastDaysUntilFull(
				[
					{ at: day(0), usedBytes: 9 },
					{ at: day(1), usedBytes: 5 },
				],
				100,
			),
		).toBeNull()
	})
})

describe('helpers', () => {
	it('splits mount points', () => expect(parseMountpoints(' /, /data ,')).toEqual(['/', '/data']))
	it('reads the hourly aggregate beyond 24 h', () => {
		expect(periodUsesSnapshots('24h')).toBe(false)
		expect(periodUsesSnapshots('7d')).toBe(true)
	})
})
