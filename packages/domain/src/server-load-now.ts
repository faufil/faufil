import type { LoadPoint, ServerLoadReading } from './server-load'

// The machine "now": what the heartbeats, the « Serveur » signal and the Santé page judge,
// in absolute values. Gauges (disk, memory) come from the newest point of the window that
// carries them; rates (CPU, network) are the mean over the window, so a one-minute spike
// wakes nobody. `readServerLoad` turns this into percentages: there is no second calculation.

export interface GaugeNow {
	usedBytes: number
	totalBytes: number
	percent: number
}

export interface ServerLoadNow {
	// The newest point of the window that carries a machine figure.
	at: Date
	// Mean of the cores used; `percent` is the mean of each point's share of its cores.
	cpu: { coresUsed: number; cores: number; percent: number } | null
	memory: GaugeNow | null
	// Every mount point of the newest point that has disks.
	disks: Record<string, GaugeNow>
	// Mean rate of each direction. `percent` is the busier direction against the declared
	// line, `null` without a capacity (never guessed).
	network: {
		rxBytesPerSec: number | null
		txBytesPerSec: number | null
		busiestBytesPerSec: number
		percent: number | null
	} | null
}

export interface ServerLoadNowOptions {
	now: Date
	windowMs: number
	networkCapacityMbps?: number | null
}

function mean(values: number[]): number | null {
	return values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length
}

const gauge = (usedBytes: number, totalBytes: number): GaugeNow => ({
	usedBytes,
	totalBytes,
	percent: (usedBytes / totalBytes) * 100,
})

function hasFigure(p: LoadPoint): boolean {
	return (
		Object.keys(p.disks ?? {}).length > 0 ||
		p.memUsedBytes !== null ||
		p.cpuCoresUsed !== null ||
		p.netRxBytesPerSec !== null ||
		p.netTxBytesPerSec !== null
	)
}

function readDisks(recent: readonly LoadPoint[]): Record<string, GaugeNow> {
	for (const p of recent) {
		const entries = Object.entries(p.disks ?? {}).filter(([, d]) => d.totalBytes > 0)
		if (entries.length > 0) {
			return Object.fromEntries(entries.map(([m, d]) => [m, gauge(d.usedBytes, d.totalBytes)]))
		}
	}
	return {}
}

function readMemory(recent: readonly LoadPoint[]): GaugeNow | null {
	const p = recent.find(
		(q) => q.memUsedBytes !== null && q.memTotalBytes !== null && q.memTotalBytes > 0,
	)
	return p ? gauge(p.memUsedBytes as number, p.memTotalBytes as number) : null
}

function readCpu(recent: readonly LoadPoint[]): ServerLoadNow['cpu'] {
	const measured = recent.filter(
		(p) => p.cpuCoresUsed !== null && p.cpuCores !== null && p.cpuCores > 0,
	)
	const newest = measured[0]
	if (!newest) return null
	return {
		coresUsed: mean(measured.map((p) => p.cpuCoresUsed as number)) as number,
		cores: newest.cpuCores as number,
		percent: mean(
			measured.map((p) => ((p.cpuCoresUsed as number) / (p.cpuCores as number)) * 100),
		) as number,
	}
}

function readNetwork(
	recent: readonly LoadPoint[],
	capacityMbps: number | null | undefined,
): ServerLoadNow['network'] {
	const rx = mean(recent.flatMap((p) => (p.netRxBytesPerSec === null ? [] : [p.netRxBytesPerSec])))
	const tx = mean(recent.flatMap((p) => (p.netTxBytesPerSec === null ? [] : [p.netTxBytesPerSec])))
	if (rx === null && tx === null) return null
	const busiest = Math.max(rx ?? 0, tx ?? 0)
	const percent =
		capacityMbps && capacityMbps > 0 ? ((busiest * 8) / (capacityMbps * 1_000_000)) * 100 : null
	return { rxBytesPerSec: rx, txBytesPerSec: tx, busiestBytesPerSec: busiest, percent }
}

// `null` when no point of the window carries a machine figure: the collection stopped.
export function readServerLoadNow(
	points: readonly LoadPoint[],
	{ now, windowMs, networkCapacityMbps }: ServerLoadNowOptions,
): ServerLoadNow | null {
	const since = now.getTime() - windowMs
	const recent = points
		.filter((p) => p.capturedAt.getTime() >= since && p.capturedAt.getTime() <= now.getTime())
		.filter(hasFigure)
		.sort((a, b) => b.capturedAt.getTime() - a.capturedAt.getTime())
	const newest = recent[0]
	if (!newest) return null
	return {
		at: newest.capturedAt,
		cpu: readCpu(recent),
		memory: readMemory(recent),
		disks: readDisks(recent),
		network: readNetwork(recent, networkCapacityMbps),
	}
}

// The percentages `findServerLoadProblems` and the colours judge. Disk is the fullest mount.
export function loadPercents(
	reading: Pick<ServerLoadNow, 'cpu' | 'memory' | 'disks' | 'network'> | null,
): ServerLoadReading {
	const disks = Object.values(reading?.disks ?? {}).map((d) => d.percent)
	return {
		disk: disks.length > 0 ? Math.max(...disks) : null,
		memory: reading?.memory?.percent ?? null,
		cpu: reading?.cpu?.percent ?? null,
		network: reading?.network?.percent ?? null,
	}
}
