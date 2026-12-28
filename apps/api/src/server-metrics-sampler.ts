// The in-process sampler behind the "Serveur" tab. Once a minute it
// reads node-exporter's /metrics (the machine), turns the counters into rates against the
// previous reading, gathers what Faufil itself consumes (the API, the database, the services of
// the namespace) and stores one point. The API runs as a single replica, so one
// timer is enough. A failed read is logged and leaves that part of the point empty, never an
// exception that could take the API down.
import { readFile } from 'node:fs/promises'
import {
	EMPTY_NAVIS_POINT,
	computeMetricsPoint,
	extractRawReading,
	parsePrometheusText,
	serverConfig,
} from '@faufil/domain'
import type { MetricsPoint, NavisPoint, RawReading, ServicesUsage } from '@faufil/domain'
import {
	countPositionsReceivedSince,
	maintainServerMetrics,
	openRealtimeConnections,
	readDatabaseGauges,
	recordServerMetricsPoint,
} from '@faufil/shared'

import { type InProcessCollector, startInProcessCollector } from './navis-metrics-collector'
import { fetchNamespaceServiceUsage } from './supervision/kubernetes-services'

export const SERVER_METRICS_INTERVAL_MS = 60_000
const FETCH_TIMEOUT_MS = 10_000
const SERVICE_ACCOUNT_TOKEN_PATH = '/var/run/secrets/kubernetes.io/serviceaccount/token'
const KUBERNETES_API_URL = 'https://kubernetes.default.svc'

export interface SamplerDeps {
	// Undefined when node-exporter is not configured: the machine part of the point stays empty.
	fetchMetrics: (() => Promise<string>) | undefined
	mountpoints: readonly string[]
	// What the API process measured over the minute that just ended.
	drainInProcess: () => ReturnType<InProcessCollector['drain']>
	// Undefined outside k3s (docker-compose): the services stay unknown.
	fetchServices: (() => Promise<ServicesUsage>) | undefined
	readDatabase: () => Promise<
		Pick<NavisPoint, 'dbSizeBytes' | 'positionsTableBytes' | 'dbConnections' | 'dbMaxConnections'>
	>
	countPositionsSince: (since: Date) => Promise<number | null>
	openConnections: () => number
	record: (point: MetricsPoint, navis: NavisPoint) => Promise<void>
	maintain: (now: Date) => Promise<void>
	now: () => Date
	log: (message: string, error?: unknown) => void
}

function emptyMachinePoint(at: Date): MetricsPoint {
	return {
		capturedAt: at,
		disks: {},
		memUsedBytes: null,
		memTotalBytes: null,
		swapUsedBytes: null,
		cpuCoresUsed: null,
		cpuCores: null,
		load1: null,
		cpuIowaitRatio: null,
		netRxBytesPerSec: null,
		netTxBytesPerSec: null,
	}
}

// One tick: read, convert, store, maintain. Each source fails on its own, so a node-exporter
// outage still leaves the Faufil figures (and the reverse): the incident is when they matter.
export function createSampler(deps: SamplerDeps): () => Promise<void> {
	let previous: RawReading | null = null
	let previousTickAt: Date | null = null
	return async () => {
		const at = deps.now()
		try {
			let machine = emptyMachinePoint(at)
			if (deps.fetchMetrics) {
				try {
					const reading = extractRawReading(
						parsePrometheusText(await deps.fetchMetrics()),
						deps.mountpoints,
						at,
					)
					machine = computeMetricsPoint(previous, reading)
					previous = reading
				} catch (error) {
					// Forget the previous reading: a rate across a gap would be misleading.
					previous = null
					deps.log('[server-metrics] node-exporter read failed', error)
				}
			}
			const navis = await collectNavisPoint(deps, previousTickAt, at)
			previousTickAt = at
			await deps.record(machine, navis)
			await deps.maintain(at)
		} catch (error) {
			deps.log('[server-metrics] sample failed', error)
		}
	}
}

async function collectNavisPoint(
	deps: SamplerDeps,
	previousTickAt: Date | null,
	at: Date,
): Promise<NavisPoint> {
	const inProcess = deps.drainInProcess()
	const [database, positions, services] = await Promise.all([
		deps.readDatabase().catch((error) => {
			deps.log('[server-metrics] database read failed', error)
			return null
		}),
		previousTickAt
			? deps.countPositionsSince(previousTickAt).catch((error) => {
					deps.log('[server-metrics] positions count failed', error)
					return null
				})
			: Promise.resolve(null),
		deps.fetchServices
			? deps.fetchServices().catch((error) => {
					deps.log('[server-metrics] services read failed', error)
					return null
				})
			: Promise.resolve(null),
	])
	const minutes = previousTickAt ? (at.getTime() - previousTickAt.getTime()) / 60_000 : 0
	return {
		...EMPTY_NAVIS_POINT,
		requestsPerMin: inProcess.requests,
		errors5xxPerMin: inProcess.errors5xx,
		latencyP95Ms: inProcess.latencyP95Ms,
		eventLoopDelayP99Ms: inProcess.eventLoopDelayP99Ms,
		realtimeConnections: deps.openConnections(),
		processRssBytes: inProcess.processRssBytes,
		...database,
		positionsPerMin: positions !== null && minutes > 0 ? positions / minutes : null,
		services,
	}
}

// The in-cluster read of the namespace's services, or undefined when Faufil does not run on
// k3s (no namespace declared): docker-compose has no Kubernetes API, and reading the Docker
// socket would hand over the host.
function servicesReader(namespace: string | undefined): SamplerDeps['fetchServices'] {
	if (!namespace) return undefined
	return async () => {
		const token = (await readFile(SERVICE_ACCOUNT_TOKEN_PATH, 'utf8')).trim()
		return fetchNamespaceServiceUsage({ baseUrl: KUBERNETES_API_URL, token }, namespace)
	}
}

// Start the timer. The Faufil block is sampled whether or not node-exporter is configured.
export function startServerMetricsSampler(): (() => void) | undefined {
	const { nodeExporterUrl, diskMountpoints, k8sNamespace } = serverConfig().metrics
	const collector = startInProcessCollector()
	const url = nodeExporterUrl ? new URL('/metrics', nodeExporterUrl).toString() : undefined
	const tick = createSampler({
		fetchMetrics: url
			? async () => {
					const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
					if (!response.ok) throw new Error(`node-exporter answered ${response.status}`)
					return response.text()
				}
			: undefined,
		mountpoints: diskMountpoints,
		drainInProcess: collector.drain,
		fetchServices: servicesReader(k8sNamespace),
		readDatabase: readDatabaseGauges,
		countPositionsSince: countPositionsReceivedSince,
		openConnections: openRealtimeConnections,
		record: recordServerMetricsPoint,
		maintain: maintainServerMetrics,
		now: () => new Date(),
		log: (message, error) => console.error(message, error),
	})
	void tick()
	const timer = setInterval(() => void tick(), SERVER_METRICS_INTERVAL_MS)
	timer.unref()
	return () => {
		clearInterval(timer)
		collector.stop()
	}
}
