import { describe, expect, it } from 'vitest'

import {
	CAPACITY_THRESHOLDS,
	DISK_THRESHOLDS,
	POD_NOT_READY_GRACE_MS,
	REALTIME_HEARTBEAT_MAX_AGE_MS,
	checkPods,
	checkRealtimeFreshness,
	checkUsage,
} from './heartbeat-checks'

const now = new Date('2026-08-31T12:00:00.000Z')

describe('checkRealtimeFreshness', () => {
	it('is ok when the last position landed well within the max age', () => {
		const lastReceivedAt = new Date(now.getTime() - 30_000)
		expect(checkRealtimeFreshness({ lastReceivedAt, now }).status).toBe('ok')
	})

	it('alerts once the age crosses the max (even though /health would still answer 200)', () => {
		const lastReceivedAt = new Date(now.getTime() - REALTIME_HEARTBEAT_MAX_AGE_MS - 1)
		expect(checkRealtimeFreshness({ lastReceivedAt, now }).status).toBe('alert')
	})

	it('does not alert exactly at the boundary', () => {
		const lastReceivedAt = new Date(now.getTime() - REALTIME_HEARTBEAT_MAX_AGE_MS)
		expect(checkRealtimeFreshness({ lastReceivedAt, now }).status).toBe('ok')
	})

	it('alerts when no position has ever been received', () => {
		expect(checkRealtimeFreshness({ lastReceivedAt: null, now }).status).toBe('alert')
	})

	it('honours a custom maxAgeMs', () => {
		const lastReceivedAt = new Date(now.getTime() - 5_000)
		expect(checkRealtimeFreshness({ lastReceivedAt, now, maxAgeMs: 1_000 }).status).toBe('alert')
	})
})

describe('checkUsage — shared by navis-disk and navis-capacity', () => {
	it('is ok comfortably under the warn threshold', () => {
		const result = checkUsage({
			label: 'disk',
			usedBytes: 50,
			totalBytes: 100,
			thresholds: DISK_THRESHOLDS,
		})
		expect(result.status).toBe('ok')
	})

	it('warns at the disk warn threshold (85%) without alerting', () => {
		const result = checkUsage({
			label: 'disk',
			usedBytes: 85,
			totalBytes: 100,
			thresholds: DISK_THRESHOLDS,
		})
		expect(result.status).toBe('warn')
	})

	it('alerts at the disk alert threshold (90%)', () => {
		const result = checkUsage({
			label: 'disk',
			usedBytes: 90,
			totalBytes: 100,
			thresholds: DISK_THRESHOLDS,
		})
		expect(result.status).toBe('alert')
	})

	it('just under the disk alert threshold is still only a warning', () => {
		const result = checkUsage({
			label: 'disk',
			usedBytes: 89.9,
			totalBytes: 100,
			thresholds: DISK_THRESHOLDS,
		})
		expect(result.status).toBe('warn')
	})

	it('warns at the capacity warn threshold (85%)', () => {
		const result = checkUsage({
			label: 'capacity',
			usedBytes: 85,
			totalBytes: 100,
			thresholds: CAPACITY_THRESHOLDS,
		})
		expect(result.status).toBe('warn')
	})

	it('alerts at the capacity alert threshold (92%)', () => {
		const result = checkUsage({
			label: 'capacity',
			usedBytes: 92,
			totalBytes: 100,
			thresholds: CAPACITY_THRESHOLDS,
		})
		expect(result.status).toBe('alert')
	})

	it('alerts rather than divides by zero when total size is unknown', () => {
		const result = checkUsage({
			label: 'disk',
			usedBytes: 1,
			totalBytes: 0,
			thresholds: DISK_THRESHOLDS,
		})
		expect(result.status).toBe('alert')
	})
})

describe('checkPods', () => {
	it('is ok with no pods', () => {
		expect(checkPods({ pods: [], now }).status).toBe('ok')
	})

	it('never alerts on a completed Job pod, regardless of readiness', () => {
		const result = checkPods({
			pods: [
				{
					name: 'purge-device-debug-logs-xyz',
					phase: 'Succeeded',
					startTime: new Date(now.getTime() - 999_999_999),
					ready: false,
					containerStatuses: [],
				},
			],
			now,
		})
		expect(result.status).toBe('ok')
	})

	it('alerts immediately on a Failed pod', () => {
		const result = checkPods({
			pods: [
				{ name: 'ors-0', phase: 'Failed', startTime: now, ready: false, containerStatuses: [] },
			],
			now,
		})
		expect(result.status).toBe('alert')
		expect(result.message).toContain('ors-0')
	})

	it('alerts immediately on CrashLoopBackOff, even a secondary service /health never sees', () => {
		const result = checkPods({
			pods: [
				{
					name: 'photon-0',
					phase: 'Running',
					startTime: now,
					ready: false,
					containerStatuses: [{ waitingReason: 'CrashLoopBackOff' }],
				},
			],
			now,
		})
		expect(result.status).toBe('alert')
		expect(result.message).toContain('CrashLoopBackOff')
	})

	it('does not alert on a not-Ready pod still inside its grace period (a normal rolling deploy)', () => {
		const result = checkPods({
			pods: [
				{
					name: 'api-abc',
					phase: 'Running',
					startTime: new Date(now.getTime() - 30_000),
					ready: false,
					containerStatuses: [],
				},
			],
			now,
		})
		expect(result.status).toBe('ok')
	})

	it('alerts on a pod stuck not-Ready past the grace period', () => {
		const result = checkPods({
			pods: [
				{
					name: 'api-abc',
					phase: 'Running',
					startTime: new Date(now.getTime() - POD_NOT_READY_GRACE_MS - 1),
					ready: false,
					containerStatuses: [],
				},
			],
			now,
		})
		expect(result.status).toBe('alert')
	})

	it('is ok when every pod is Running and Ready', () => {
		const result = checkPods({
			pods: [
				{ name: 'api-abc', phase: 'Running', startTime: now, ready: true, containerStatuses: [] },
			],
			now,
		})
		expect(result.status).toBe('ok')
	})
})
