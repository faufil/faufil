import { describe, expect, it } from 'vitest'

import { JOBS, type ScheduledJob, createScheduler, isDue } from './scheduler'

const at = (iso: string) => Date.parse(iso)

function harness(opts: { env?: Record<string, string>; hold?: boolean } = {}) {
	const started: string[] = []
	const logs: string[] = []
	const releases: Array<(code: number) => void> = []
	const scheduler = createScheduler({
		env: opts.env ?? {},
		log: (line) => logs.push(line),
		run: (job: ScheduledJob) => {
			started.push(job.name)
			if (opts.hold) return new Promise<number>((resolve) => releases.push(resolve))
			return Promise.resolve(0)
		},
	})
	return { scheduler, started, logs, releases }
}

describe('isDue', () => {
	const daily = JOBS.find((j) => j.name === 'purge-device-debug-logs') as ScheduledJob

	it('fires a daily job at its UTC hour and minute only', () => {
		expect(isDue(daily, at('2026-12-20T04:00:00Z'))).toBe(true)
		expect(isDue(daily, at('2026-12-20T05:00:00Z'))).toBe(false)
		expect(isDue(daily, at('2026-12-20T04:05:00Z'))).toBe(false)
	})

	it('matches the k3s CronJob cadence for every job', () => {
		const names = (iso: string) => JOBS.filter((j) => isDue(j, at(iso))).map((j) => j.name)
		expect(names('2026-12-20T05:30:00Z')).toEqual([
			'purge-session-tombstones',
			'sweep-operations-planned-end',
			'supervision-heartbeat',
		])
		expect(names('2026-12-20T05:45:00Z')).toContain('purge-expired-sessions')
		expect(names('2026-12-20T11:00:00Z')).toContain('capture-instance-stats-snapshot')
		expect(names('2026-12-20T11:02:00Z')).toEqual([])
	})
})

describe('createScheduler', () => {
	it('skips the minute it started in, then fires each due minute once', () => {
		const { scheduler, started } = harness()
		scheduler.tick(at('2026-12-20T04:00:10Z'))
		expect(started).toEqual([])
		scheduler.tick(at('2026-12-20T04:00:40Z'))
		expect(started).toEqual([])
		scheduler.tick(at('2026-12-20T04:05:01Z'))
		expect(started).toEqual(['sweep-operations-planned-end'])
		scheduler.tick(at('2026-12-20T04:05:31Z'))
		expect(started).toEqual(['sweep-operations-planned-end'])
	})

	it('never runs the same job twice at once', () => {
		const { scheduler, started, logs, releases } = harness({ hold: true })
		scheduler.tick(at('2026-12-20T04:00:10Z'))
		scheduler.tick(at('2026-12-20T04:05:00Z'))
		scheduler.tick(at('2026-12-20T04:10:00Z'))
		expect(started).toEqual(['sweep-operations-planned-end'])
		expect(logs.some((l) => l.includes('still going'))).toBe(true)
		releases[0]?.(0)
	})

	it('keeps running the other jobs when one fails', async () => {
		const started: string[] = []
		const logs: string[] = []
		const scheduler = createScheduler({
			env: {},
			log: (l) => logs.push(l),
			run: (job) => {
				started.push(job.name)
				return Promise.resolve(job.name === 'purge-session-tombstones' ? 1 : 0)
			},
		})
		scheduler.tick(at('2026-12-20T05:29:50Z'))
		scheduler.tick(at('2026-12-20T05:30:00Z'))
		await new Promise((r) => setTimeout(r, 0))
		expect(started).toEqual(['purge-session-tombstones', 'sweep-operations-planned-end'])
		expect(logs.some((l) => l.includes('purge-session-tombstones: FAILED (exit 1)'))).toBe(true)
		expect(logs.some((l) => l.includes('sweep-operations-planned-end: done'))).toBe(true)
	})

	it('catches up a minute missed by a late tick, but not hours of them', () => {
		const late = harness()
		late.scheduler.tick(at('2026-12-20T05:29:50Z'))
		late.scheduler.tick(at('2026-12-20T05:31:10Z'))
		expect(late.started).toContain('purge-session-tombstones')

		const asleep = harness()
		asleep.scheduler.tick(at('2026-12-20T01:00:10Z'))
		asleep.scheduler.tick(at('2026-12-20T05:46:10Z'))
		expect(asleep.started).toEqual(['purge-expired-sessions', 'sweep-operations-planned-end'])
	})

	it('runs the heartbeat only when an UPTIME_PUSH_* address is set', () => {
		expect(harness().scheduler.jobs.map((j) => j.name)).not.toContain('supervision-heartbeat')
		expect(
			harness({ env: { UPTIME_PUSH_DISK: 'https://kuma.example/api/push/x' } }).scheduler.jobs.map(
				(j) => j.name,
			),
		).toContain('supervision-heartbeat')
		expect(
			harness({ env: { UPTIME_PUSH_DISK: '' } }).scheduler.jobs.map((j) => j.name),
		).not.toContain('supervision-heartbeat')
	})
})
