import { and, db, gte, lt, pool, serverMetricsSamples } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { listAttentionSignals } from './instance-attention-signals'

afterAll(async () => {
	await pool.end()
})

function find(signals: Awaited<ReturnType<typeof listAttentionSignals>>) {
	return signals.find((signal) => signal.kind === 'serverLoad')
}

// The "Serveur" signal, read off the newest minute point. The dev/test database
// is shared and never reset, so the points live in a year no sampler or sibling suite
// writes to, and `now` is pinned inside it.
describe('serverLoad', () => {
	const NOW = new Date('2085-06-01T12:00:00Z')
	const WINDOW_START = new Date('2085-01-01T00:00:00Z')
	const WINDOW_END = new Date('2086-01-01T00:00:00Z')

	async function clean() {
		await db
			.delete(serverMetricsSamples)
			.where(
				and(
					gte(serverMetricsSamples.capturedAt, WINDOW_START),
					lt(serverMetricsSamples.capturedAt, WINDOW_END),
				),
			)
	}

	async function recordPoint(overrides: Partial<typeof serverMetricsSamples.$inferInsert> = {}) {
		await db.insert(serverMetricsSamples).values({
			id: generateId(),
			capturedAt: new Date(NOW.getTime() - 30_000),
			disks: { '/': { usedBytes: 50, totalBytes: 100 } },
			memUsedBytes: 10,
			memTotalBytes: 100,
			cpuCoresUsed: 0.5,
			cpuCores: 4,
			...overrides,
		})
	}

	const serverSignal = async () => find(await listAttentionSignals(NOW))

	it('gives no signal at 50 % of disk', async () => {
		await clean()
		await recordPoint()
		expect(await serverSignal()).toBeUndefined()
		await clean()
	})

	it('gives a medium signal at 86 % of disk and a high one at 91 %', async () => {
		await clean()
		await recordPoint({ disks: { '/': { usedBytes: 86, totalBytes: 100 } } })
		const warning = await serverSignal()
		expect(warning?.severity).toBe('medium')
		expect(warning?.resources).toEqual([
			expect.objectContaining({ resource: 'disk', level: 'warn' }),
		])

		await clean()
		await recordPoint({ disks: { '/': { usedBytes: 91, totalBytes: 100 } } })
		const alert = await serverSignal()
		expect(alert?.severity).toBe('high')
		expect(alert?.resources[0]).toMatchObject({ resource: 'disk', level: 'alert' })
		await clean()
	})

	it('lists every resource past its threshold, the worst level setting the severity', async () => {
		await clean()
		await recordPoint({
			memUsedBytes: 86, // warn (85)
			cpuCoresUsed: 3.9, // 97.5 % of 4 cores: alert
		})
		const signal = await serverSignal()
		expect(signal?.severity).toBe('high')
		expect(signal?.count).toBe(2)
		expect(signal?.resources.map((r) => r.resource)).toEqual(['cpu', 'memory'])
		await clean()
	})

	it('ignores a point older than the load window (collection stopped)', async () => {
		await clean()
		await recordPoint({
			capturedAt: new Date(NOW.getTime() - 30 * 60_000),
			disks: { '/': { usedBytes: 99, totalBytes: 100 } },
		})
		expect(await serverSignal()).toBeUndefined()
		await clean()
	})
})
