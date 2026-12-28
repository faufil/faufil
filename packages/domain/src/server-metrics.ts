// Pure logic behind the "Serveur" tab of the instance administration: parse the
// Prometheus text format node-exporter serves, turn two successive readings into rates, and
// forecast when a disk fills up. No I/O and no dependency, so the API sampler and the tests
// share one implementation.
import { z } from 'zod'

export interface PromSample {
	name: string
	labels: Record<string, string>
	value: number
}

const LABEL_RE = /([a-zA-Z_][a-zA-Z0-9_]*)="((?:[^"\\]|\\.)*)"/g

function unescapeLabel(raw: string): string {
	return raw.replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c))
}

// Parse the text exposition format `name{label="v",...} value [timestamp]`; `#` lines are comments.
// A malformed line is skipped, not thrown: one odd metric must not blind the whole reading.
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one line-by-line parser, each continue skips one kind of malformed line
export function parsePrometheusText(text: string): PromSample[] {
	const samples: PromSample[] = []
	for (const rawLine of text.split('\n')) {
		const line = rawLine.trim()
		if (line === '' || line.startsWith('#')) continue
		const brace = line.indexOf('{')
		let name: string
		let labels: Record<string, string> = {}
		let rest: string
		if (brace === -1) {
			const space = line.search(/\s/)
			if (space === -1) continue
			name = line.slice(0, space)
			rest = line.slice(space)
		} else {
			const close = line.lastIndexOf('}')
			if (close < brace) continue
			name = line.slice(0, brace)
			labels = {}
			for (const m of line.slice(brace + 1, close).matchAll(LABEL_RE)) {
				labels[m[1] as string] = unescapeLabel(m[2] as string)
			}
			rest = line.slice(close + 1)
		}
		const value = Number(rest.trim().split(/\s+/)[0])
		if (!name || !Number.isFinite(value)) continue
		samples.push({ name, labels, value })
	}
	return samples
}

export interface DiskReading {
	usedBytes: number
	totalBytes: number
}

// The raw absolute values and cumulative counters of one scrape. Counters become rates only
// once a previous reading is available (`computeMetricsPoint`).
export interface RawReading {
	at: Date
	disks: Record<string, DiskReading>
	memTotalBytes: number | null
	memAvailableBytes: number | null
	swapUsedBytes: number | null
	cpuCores: number | null
	cpuBusySeconds: number | null
	cpuIowaitSeconds: number | null
	cpuTotalSeconds: number | null
	load1: number | null
	netRxBytes: number | null
	netTxBytes: number | null
}

// Virtual interfaces that would double count (or count pod-internal traffic): the loopback,
// container bridges and veth pairs, the CNI plumbing.
const VIRTUAL_IFACE_RE = /^(lo|veth|cni|flannel|docker|br-|cali|tun|virbr)/

function sumWhere(
	samples: PromSample[],
	name: string,
	keep: (s: PromSample) => boolean = () => true,
) {
	let total = 0
	let found = false
	for (const s of samples) {
		if (s.name === name && keep(s)) {
			total += s.value
			found = true
		}
	}
	return found ? total : null
}

function single(samples: PromSample[], name: string): number | null {
	return samples.find((s) => s.name === name)?.value ?? null
}

export function extractRawReading(
	samples: PromSample[],
	mountpoints: readonly string[],
	at: Date,
): RawReading {
	const disks: Record<string, DiskReading> = {}
	for (const mountpoint of mountpoints) {
		const onMount = (s: PromSample) => s.labels.mountpoint === mountpoint
		const size = sumOnce(samples, 'node_filesystem_size_bytes', onMount)
		const free = sumOnce(samples, 'node_filesystem_free_bytes', onMount)
		if (size !== null && free !== null)
			disks[mountpoint] = { usedBytes: size - free, totalBytes: size }
	}
	const swapTotal = single(samples, 'node_memory_SwapTotal_bytes')
	const swapFree = single(samples, 'node_memory_SwapFree_bytes')
	const cpus = new Set(
		samples.filter((s) => s.name === 'node_cpu_seconds_total').map((s) => s.labels.cpu),
	)
	const cpuTotal = sumWhere(samples, 'node_cpu_seconds_total')
	const idle = sumWhere(samples, 'node_cpu_seconds_total', (s) => s.labels.mode === 'idle')
	const iowait = sumWhere(samples, 'node_cpu_seconds_total', (s) => s.labels.mode === 'iowait')
	const physicalNic = (s: PromSample) => !VIRTUAL_IFACE_RE.test(s.labels.device ?? '')
	return {
		at,
		disks,
		memTotalBytes: single(samples, 'node_memory_MemTotal_bytes'),
		memAvailableBytes: single(samples, 'node_memory_MemAvailable_bytes'),
		swapUsedBytes: swapTotal !== null && swapFree !== null ? swapTotal - swapFree : null,
		cpuCores: cpus.size > 0 ? cpus.size : null,
		cpuBusySeconds: cpuTotal !== null ? cpuTotal - (idle ?? 0) - (iowait ?? 0) : null,
		cpuIowaitSeconds: iowait,
		cpuTotalSeconds: cpuTotal,
		load1: single(samples, 'node_load1'),
		netRxBytes: sumWhere(samples, 'node_network_receive_bytes_total', physicalNic),
		netTxBytes: sumWhere(samples, 'node_network_transmit_bytes_total', physicalNic),
	}
}

// A filesystem can be exposed several times under the same mountpoint (bind mounts, several
// fstypes): the first one is the one that counts.
function sumOnce(samples: PromSample[], name: string, keep: (s: PromSample) => boolean) {
	return samples.find((s) => s.name === name && keep(s))?.value ?? null
}

// One minute of metrics, as stored. A `null` is an empty point (unknown), never a zero.
export interface MetricsPoint {
	capturedAt: Date
	disks: Record<string, DiskReading>
	memUsedBytes: number | null
	memTotalBytes: number | null
	swapUsedBytes: number | null
	cpuCoresUsed: number | null
	cpuCores: number | null
	load1: number | null
	cpuIowaitRatio: number | null
	netRxBytesPerSec: number | null
	netTxBytesPerSec: number | null
}

// Rate of a cumulative counter between two readings. A counter that went down was restarted
// (node-exporter restart, reboot): the interval is unknowable, so the point is empty rather
// than a negative rate.
function counterDelta(prev: number | null, cur: number | null): number | null {
	if (prev === null || cur === null || cur < prev) return null
	return cur - prev
}

export function computeMetricsPoint(prev: RawReading | null, cur: RawReading): MetricsPoint {
	const seconds = prev ? (cur.at.getTime() - prev.at.getTime()) / 1000 : 0
	const usable = prev !== null && seconds > 0
	const rate = (a: number | null, b: number | null) => {
		const delta = usable ? counterDelta(a, b) : null
		return delta === null ? null : delta / seconds
	}
	const busyDelta = usable ? counterDelta(prev.cpuBusySeconds, cur.cpuBusySeconds) : null
	const totalDelta = usable ? counterDelta(prev.cpuTotalSeconds, cur.cpuTotalSeconds) : null
	const iowaitDelta = usable ? counterDelta(prev.cpuIowaitSeconds, cur.cpuIowaitSeconds) : null
	return {
		capturedAt: cur.at,
		disks: cur.disks,
		memUsedBytes:
			cur.memTotalBytes !== null && cur.memAvailableBytes !== null
				? cur.memTotalBytes - cur.memAvailableBytes
				: null,
		memTotalBytes: cur.memTotalBytes,
		swapUsedBytes: cur.swapUsedBytes,
		cpuCoresUsed: busyDelta === null ? null : busyDelta / seconds,
		cpuCores: cur.cpuCores,
		load1: cur.load1,
		cpuIowaitRatio: iowaitDelta === null || !totalDelta ? null : iowaitDelta / totalDelta,
		netRxBytesPerSec: rate(prev?.netRxBytes ?? null, cur.netRxBytes),
		netTxBytesPerSec: rate(prev?.netTxBytes ?? null, cur.netTxBytes),
	}
}

export const SERVER_METRICS_PERIODS = ['1h', '24h', '7d', '30d', '1y'] as const
export const serverMetricsPeriodSchema = z.enum(SERVER_METRICS_PERIODS)
export type ServerMetricsPeriod = z.infer<typeof serverMetricsPeriodSchema>

export const SERVER_METRICS_PERIOD_SECONDS: Record<ServerMetricsPeriod, number> = {
	'1h': 3_600,
	'24h': 86_400,
	'7d': 7 * 86_400,
	'30d': 30 * 86_400,
	'1y': 365 * 86_400,
}

// Retention: minute points 14 days; the hourly history lives in
// `instance_stats_snapshots`, which has none.
export const SERVER_METRICS_MINUTE_RETENTION_DAYS = 14

// 1 h and 24 h read the minute points; longer periods read the server columns of the hourly snapshots.
export function periodUsesSnapshots(period: ServerMetricsPeriod): boolean {
	return SERVER_METRICS_PERIOD_SECONDS[period] > SERVER_METRICS_PERIOD_SECONDS['24h']
}

export interface UsagePoint {
	at: Date
	usedBytes: number
}

// "Full in N days" from a least-squares line through the points (the last 7 days). Returns
// null unless usage actually grows: a flat or shrinking disk has no ETA to display.
export function forecastDaysUntilFull(points: UsagePoint[], totalBytes: number): number | null {
	if (points.length < 2 || totalBytes <= 0) return null
	const t0 = points[0]?.at.getTime() ?? 0
	const xs = points.map((p) => (p.at.getTime() - t0) / 86_400_000)
	const ys = points.map((p) => p.usedBytes)
	const n = points.length
	const meanX = xs.reduce((a, b) => a + b, 0) / n
	const meanY = ys.reduce((a, b) => a + b, 0) / n
	let num = 0
	let den = 0
	for (let i = 0; i < n; i++) {
		num += ((xs[i] as number) - meanX) * ((ys[i] as number) - meanY)
		den += ((xs[i] as number) - meanX) ** 2
	}
	if (den === 0) return null
	const slopePerDay = num / den
	if (slopePerDay <= 0) return null
	const last = points[n - 1]?.usedBytes ?? 0
	const days = (totalBytes - last) / slopePerDay
	return days < 0 ? 0 : days
}

export function parseMountpoints(raw: string): string[] {
	return raw
		.split(',')
		.map((m) => m.trim())
		.filter(Boolean)
}
