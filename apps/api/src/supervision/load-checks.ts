// The load heartbeats that read the minute points: navis-cpu, navis-network
// and, outside k3s, navis-capacity. Pure like heartbeat-checks.ts, which owns `checkUsage`.
import {
	CAPACITY_THRESHOLDS,
	CPU_THRESHOLDS,
	type LoadPoint,
	NETWORK_THRESHOLDS,
	SERVER_LOAD_WINDOW_MS,
	type UsageThresholds,
	readServerLoad,
} from '@faufil/domain'

import { type HeartbeatResult, checkUsage } from './heartbeat-checks'

// All three return `null` when the window holds no usable point: collection stopped, so the
// caller withholds the ping and Uptime Kuma alerts — the dead man's switch the issue wants.
export interface LoadCheckInput {
	points: readonly LoadPoint[]
	now: Date
}

function percentCheck(
	label: string,
	percent: number | null,
	thresholds: UsageThresholds,
	suffix: string,
): HeartbeatResult | null {
	if (percent === null) return null
	// 1 byte of precision is irrelevant here: `checkUsage` does the two-tier comparison and
	// the message, so this reuses it with a 0..100 scale.
	return checkUsage({
		label: `${label}${suffix}`,
		usedBytes: percent,
		totalBytes: 100,
		thresholds,
	})
}

const WINDOW_LABEL = ` (mean over ${SERVER_LOAD_WINDOW_MS / 60_000} min)`

export function checkCpu({ points, now }: LoadCheckInput): HeartbeatResult | null {
	return percentCheck('cpu', readServerLoad(points, { now }).cpu, CPU_THRESHOLDS, WINDOW_LABEL)
}

export interface NetworkCheckInput extends LoadCheckInput {
	capacityMbps: number | undefined
}

// `undefined` capacity is "not configured" and is the caller's to log and skip — this only
// judges a line whose capacity is known.
export function checkNetwork({
	points,
	now,
	capacityMbps,
}: NetworkCheckInput): HeartbeatResult | null {
	return percentCheck(
		'network',
		readServerLoad(points, { now, networkCapacityMbps: capacityMbps }).network,
		NETWORK_THRESHOLDS,
		WINDOW_LABEL,
	)
}

// Self-hosted `navis-capacity`: no `metrics-server` outside k3s, so the newest minute point's
// memory stands in for the node reading.
export function checkMemoryFromPoints({ points, now }: LoadCheckInput): HeartbeatResult | null {
	return percentCheck('capacity', readServerLoad(points, { now }).memory, CAPACITY_THRESHOLDS, '')
}
