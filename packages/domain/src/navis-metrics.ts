// Pure logic behind the "Faufil" block of the "Serveur" tab: what Faufil itself consumes
// and suffers (API, database, realtime, k3s services), on top of the machine figures
// (CPU, memory, disk). No I/O, so the API sampler and the tests share one implementation.

// Upper bounds (ms) of the latency histogram. A fixed array of counters is all the memory a
// minute of traffic costs, however many requests it holds; the last bucket is open-ended.
export const LATENCY_BUCKETS_MS = [
	5, 10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000,
] as const

export interface RequestWindowSnapshot {
	requests: number
	errors5xx: number
	// Null when no request landed in the window: an empty minute has no latency, not a zero one.
	latencyP95Ms: number | null
}

// One minute of API traffic. `drain()` returns the counts and starts the next window from
// zero, so nothing accumulates between minutes and the histogram stays bounded.
export class RequestWindow {
	private requests = 0
	private errors5xx = 0
	private readonly buckets = new Array<number>(LATENCY_BUCKETS_MS.length + 1).fill(0)

	recordRequest(durationMs: number): void {
		this.requests += 1
		const index = LATENCY_BUCKETS_MS.findIndex((upper) => durationMs <= upper)
		this.buckets[index === -1 ? LATENCY_BUCKETS_MS.length : index] += 1
	}

	recordServerError(): void {
		this.errors5xx += 1
	}

	drain(): RequestWindowSnapshot {
		const snapshot: RequestWindowSnapshot = {
			requests: this.requests,
			errors5xx: this.errors5xx,
			latencyP95Ms: percentileFromBuckets(this.buckets, 0.95),
		}
		this.requests = 0
		this.errors5xx = 0
		this.buckets.fill(0)
		return snapshot
	}
}

// Upper bound of the bucket holding the given percentile. The open-ended last bucket reports
// the largest finite bound: the figure is "at least this slow", never invented beyond it.
export function percentileFromBuckets(buckets: readonly number[], quantile: number): number | null {
	const total = buckets.reduce((a, b) => a + b, 0)
	if (total === 0) return null
	const rank = Math.ceil(total * quantile)
	let seen = 0
	for (let i = 0; i < buckets.length; i++) {
		seen += buckets[i] ?? 0
		if (seen >= rank) {
			return LATENCY_BUCKETS_MS[Math.min(i, LATENCY_BUCKETS_MS.length - 1)] ?? null
		}
	}
	return null
}

// One service of the `navis` namespace at one instant. `restartCount` is cumulative (the sum
// over the service's pods); the restarts of a period are read from its increments.
export interface ServiceUsage {
	memBytes: number | null
	cpuCores: number | null
	restartCount: number
}
export type ServicesUsage = Record<string, ServiceUsage>

// Restarts over a series of cumulative counts: the sum of the positive steps. A drop means a
// pod was replaced (its count restarted from zero), which is not a restart to subtract.
export function restartsInSeries(counts: readonly number[]): number {
	let restarts = 0
	for (let i = 1; i < counts.length; i++) {
		const step = (counts[i] ?? 0) - (counts[i - 1] ?? 0)
		if (step > 0) restarts += step
	}
	return restarts
}

// Memory and CPU the services add up to, for the "Faufil' share of the machine" line.
export function sumServices(services: ServicesUsage): { memBytes: number; cpuCores: number } {
	let memBytes = 0
	let cpuCores = 0
	for (const usage of Object.values(services)) {
		memBytes += usage.memBytes ?? 0
		cpuCores += usage.cpuCores ?? 0
	}
	return { memBytes, cpuCores }
}

// One minute of what Faufil consumes, as stored next to the machine columns. A null is
// unknown (nothing measured, source unavailable), never a zero.
export interface NavisPoint {
	requestsPerMin: number | null
	errors5xxPerMin: number | null
	latencyP95Ms: number | null
	eventLoopDelayP99Ms: number | null
	realtimeConnections: number | null
	processRssBytes: number | null
	dbSizeBytes: number | null
	positionsTableBytes: number | null
	dbConnections: number | null
	dbMaxConnections: number | null
	positionsPerMin: number | null
	// Null outside k3s: the services are not readable there (no Docker socket, by design).
	services: ServicesUsage | null
}

export const EMPTY_NAVIS_POINT: NavisPoint = {
	requestsPerMin: null,
	errors5xxPerMin: null,
	latencyP95Ms: null,
	eventLoopDelayP99Ms: null,
	realtimeConnections: null,
	processRssBytes: null,
	dbSizeBytes: null,
	positionsTableBytes: null,
	dbConnections: null,
	dbMaxConnections: null,
	positionsPerMin: null,
	services: null,
}
