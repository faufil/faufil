// The single home of the server-load thresholds and of how a reading is turned into a
// level. Two readers share it: the `supervision-heartbeat` script
// (apps/api) that pushes to Uptime Kuma while everything is green, and the "Serveur" signal of
// the instance admin "À traiter" encart (packages/shared), and the Santé page. No number
// lives anywhere else.
//
// Pure, no I/O: the callers hand in the minute points they already read from
// `server_metrics_samples`.

import { loadPercents, readServerLoadNow } from './server-load-now'

export * from './server-load-now'

export type LoadLevel = 'ok' | 'warn' | 'alert'

export interface UsageThresholds {
	warnPercent: number
	alertPercent: number
}

// 85/90 for the node disk (about 47 GB left on 467 GB at the alert).
// The PVC `postgres` is `df`'d, but `local-path` has no quota: this is the node's filesystem.
export const DISK_THRESHOLDS: UsageThresholds = { warnPercent: 85, alertPercent: 90 }

// Node memory *usage* (not the sum of `requests`, a slower concern tracked at
// dimensioning time).
export const CAPACITY_THRESHOLDS: UsageThresholds = { warnPercent: 85, alertPercent: 92 }

// CPU, averaged over the window below so a one-minute spike wakes nobody.
export const CPU_THRESHOLDS: UsageThresholds = { warnPercent: 85, alertPercent: 95 }

// The busier direction of the line over the window, against the declared capacity.
export const NETWORK_THRESHOLDS: UsageThresholds = { warnPercent: 80, alertPercent: 95 }

// The mean over this many minutes is what CPU and network heartbeats judge; it is also how
// recent a minute point must be to count at all (no point inside it = collection stopped).
export const SERVER_LOAD_WINDOW_MS = 10 * 60 * 1000

export function classifyUsagePercent(percent: number, thresholds: UsageThresholds): LoadLevel {
	if (percent >= thresholds.alertPercent) return 'alert'
	if (percent >= thresholds.warnPercent) return 'warn'
	return 'ok'
}

// The slice of a minute point the load readings need (a structural subset of `MetricsPoint`
// and of a `server_metrics_samples` row).
export interface LoadPoint {
	capturedAt: Date
	disks: Record<string, { usedBytes: number; totalBytes: number }> | null
	memUsedBytes: number | null
	memTotalBytes: number | null
	cpuCoresUsed: number | null
	cpuCores: number | null
	netRxBytesPerSec: number | null
	netTxBytesPerSec: number | null
}

// Percentages used per resource, `null` when no point in the window carries the figure.
// Gauges (disk, memory) read the newest point that has them; rates (CPU, network) are the
// mean over the window. Disk is the fullest tracked mount point.
export interface ServerLoadReading {
	disk: number | null
	memory: number | null
	cpu: number | null
	network: number | null
}

export interface ServerLoadOptions {
	now: Date
	windowMs?: number
	// Megabits per second of the line; absent, the network reading is `null` (never guessed).
	networkCapacityMbps?: number | null
}

export function readServerLoad(
	points: readonly LoadPoint[],
	{ now, windowMs = SERVER_LOAD_WINDOW_MS, networkCapacityMbps }: ServerLoadOptions,
): ServerLoadReading {
	return loadPercents(readServerLoadNow(points, { now, windowMs, networkCapacityMbps }))
}

export const SERVER_LOAD_RESOURCES = ['disk', 'memory', 'cpu', 'network'] as const
export type ServerLoadResource = (typeof SERVER_LOAD_RESOURCES)[number]

export const SERVER_LOAD_THRESHOLDS: Record<ServerLoadResource, UsageThresholds> = {
	disk: DISK_THRESHOLDS,
	memory: CAPACITY_THRESHOLDS,
	cpu: CPU_THRESHOLDS,
	network: NETWORK_THRESHOLDS,
}

export interface ServerLoadFinding {
	resource: ServerLoadResource
	level: 'warn' | 'alert'
	percent: number
}

// Every resource over its warning threshold, worst first. Green resources are absent.
export function findServerLoadProblems(reading: ServerLoadReading): ServerLoadFinding[] {
	const findings: ServerLoadFinding[] = []
	for (const resource of SERVER_LOAD_RESOURCES) {
		const percent = reading[resource]
		if (percent === null) continue
		const level = classifyUsagePercent(percent, SERVER_LOAD_THRESHOLDS[resource])
		if (level !== 'ok') findings.push({ resource, level, percent })
	}
	return findings.sort(
		(a, b) => Number(b.level === 'alert') - Number(a.level === 'alert') || b.percent - a.percent,
	)
}
