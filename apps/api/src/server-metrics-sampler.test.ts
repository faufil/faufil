import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { MetricsPoint, NavisPoint } from '@faufil/domain'
import { describe, expect, it, vi } from 'vitest'

import { type SamplerDeps, createSampler } from './server-metrics-sampler'

const FIXTURE = readFileSync(
	join(__dirname, '../../../packages/domain/src/fixtures/node-exporter-sample.txt'),
	'utf8',
)

const inProcess = {
	requests: 120,
	errors5xx: 2,
	latencyP95Ms: 100,
	eventLoopDelayP99Ms: 12,
	processRssBytes: 400_000_000,
}

function deps(overrides: Partial<SamplerDeps> = {}) {
	const recorded: Array<{ machine: MetricsPoint; navis: NavisPoint }> = []
	const base: SamplerDeps = {
		fetchMetrics: async () => FIXTURE,
		mountpoints: ['/'],
		drainInProcess: () => inProcess,
		fetchServices: undefined,
		readDatabase: async () => ({
			dbSizeBytes: 5_000,
			positionsTableBytes: 3_000,
			dbConnections: 7,
			dbMaxConnections: 100,
		}),
		countPositionsSince: async () => 300,
		openConnections: () => 4,
		record: async (machine, navis) => void recorded.push({ machine, navis }),
		maintain: async () => {},
		now: () => new Date(),
		log: () => {},
	}
	return { recorded, deps: { ...base, ...overrides } }
}

describe('server metrics sampler', () => {
	it('stores one point per tick and keeps the first one rate-free', async () => {
		let clock = Date.parse('2026-12-18T10:00:00Z')
		const { recorded, deps: d } = deps({ now: () => new Date(clock) })
		const tick = createSampler(d)
		await tick()
		clock += 60_000
		await tick()
		expect(recorded).toHaveLength(2)
		expect(recorded[0]?.machine.netRxBytesPerSec).toBeNull()
		// Identical counters between the two scrapes: a real zero rate, not an empty point.
		expect(recorded[1]?.machine.netRxBytesPerSec).toBe(0)
	})

	it('fills the Faufil point from the process, the database and the open connections', async () => {
		let clock = Date.parse('2026-12-18T10:00:00Z')
		const { recorded, deps: d } = deps({ now: () => new Date(clock) })
		const tick = createSampler(d)
		await tick()
		clock += 60_000
		await tick()
		const [first, second] = recorded.map((r) => r.navis)
		expect(second).toMatchObject({
			requestsPerMin: 120,
			errors5xxPerMin: 2,
			latencyP95Ms: 100,
			eventLoopDelayP99Ms: 12,
			realtimeConnections: 4,
			processRssBytes: 400_000_000,
			dbSizeBytes: 5_000,
			positionsTableBytes: 3_000,
			dbConnections: 7,
			dbMaxConnections: 100,
			positionsPerMin: 300,
			services: null,
		})
		// No previous tick: the rate of positions is unknown, not zero.
		expect(first?.positionsPerMin).toBeNull()
	})

	it('records the Faufil point without node-exporter and leaves the machine empty', async () => {
		const { recorded, deps: d } = deps({ fetchMetrics: undefined })
		await createSampler(d)()
		expect(recorded).toHaveLength(1)
		expect(recorded[0]?.machine.memUsedBytes).toBeNull()
		expect(recorded[0]?.navis.requestsPerMin).toBe(120)
	})

	it('records the services when they are readable and null when the read fails', async () => {
		const services = { api: { memBytes: 1, cpuCores: 0.1, restartCount: 0 } }
		const ok = deps({ fetchServices: async () => services })
		await createSampler(ok.deps)()
		expect(ok.recorded[0]?.navis.services).toEqual(services)

		const log = vi.fn()
		const failing = deps({
			fetchServices: async () => {
				throw new Error('forbidden')
			},
			log,
		})
		await createSampler(failing.deps)()
		expect(failing.recorded[0]?.navis.services).toBeNull()
		expect(failing.recorded[0]?.navis.requestsPerMin).toBe(120)
		expect(log).toHaveBeenCalledOnce()
	})

	it('logs a failed node-exporter read, keeps the Faufil point, and never throws', async () => {
		const log = vi.fn()
		const { recorded, deps: d } = deps({
			fetchMetrics: async () => {
				throw new Error('connection refused')
			},
			log,
		})
		await expect(createSampler(d)()).resolves.toBeUndefined()
		expect(log).toHaveBeenCalledOnce()
		expect(recorded).toHaveLength(1)
		expect(recorded[0]?.machine.memUsedBytes).toBeNull()
		expect(recorded[0]?.navis.dbConnections).toBe(7)
	})

	it('survives a database that cannot be read', async () => {
		const log = vi.fn()
		const { recorded, deps: d } = deps({
			readDatabase: async () => {
				throw new Error('down')
			},
			log,
		})
		await createSampler(d)()
		expect(recorded[0]?.navis.dbSizeBytes).toBeNull()
		expect(recorded[0]?.navis.requestsPerMin).toBe(120)
	})
})
