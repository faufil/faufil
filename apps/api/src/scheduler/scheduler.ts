// The self-hosted scheduler. On the managed cloud tier the standalone
// scripts in apps/api/scripts are run by k3s CronJobs (infra/k8s/*-cronjob.yaml); a
// `docker compose` install has no such thing, so one container of the api image runs this
// loop instead. No new dependency and no cron expression parser: the schedule is a fixed
// table, kept in step with the CronJob schedules by hand (UTC, like the CronJobs).
//
// Pure scheduling logic lives here, unit-tested with a fake clock; the process wiring
// (spawning `pnpm run <script>`, signals) is apps/api/scripts/scheduler.ts.

export interface ScheduledJob {
	// Name shown in the logs and the admin docs (the k3s CronJob name).
	name: string
	// package.json script run for this job.
	script: string
	// UTC minutes of the hour at which the job fires.
	minutes: readonly number[]
	// UTC hours of the day; omitted = every hour.
	hours?: readonly number[]
	// Skipped (logged once at startup) when this returns false.
	enabled?: (env: Readonly<Record<string, string | undefined>>) => boolean
}

const range = (count: number, step: number): number[] =>
	Array.from({ length: Math.ceil(count / step) }, (_, i) => i * step)

const everyFiveMinutes = range(60, 5)

// Same cadence as infra/k8s/*-cronjob.yaml. `pg-backup` is not here: it needs pg_dump and
// restic, so it runs in its own container (deploy/backup).
export const JOBS: readonly ScheduledJob[] = [
	{
		name: 'capture-instance-stats-snapshot',
		script: 'capture:instance-stats-snapshot',
		minutes: [0],
	},
	{ name: 'purge-device-debug-logs', script: 'purge:device-debug-logs', minutes: [0], hours: [4] },
	{ name: 'purge-phone-measures', script: 'purge:phone-measures', minutes: [15], hours: [4] },
	{
		name: 'purge-expired-contact-data',
		script: 'purge:expired-contact-data',
		minutes: [30],
		hours: [4],
	},
	{
		name: 'sweep-operation-history-retention',
		script: 'sweep:operation-history-retention',
		minutes: [0],
		hours: [5],
	},
	{
		name: 'purge-session-tombstones',
		script: 'purge:session-tombstones',
		minutes: [30],
		hours: [5],
	},
	{ name: 'purge-expired-sessions', script: 'purge:expired-sessions', minutes: [45], hours: [5] },
	{
		name: 'sweep-operations-planned-end',
		script: 'sweep:operations-planned-end',
		minutes: everyFiveMinutes,
	},
	{
		name: 'supervision-heartbeat',
		script: 'supervision:heartbeat',
		minutes: everyFiveMinutes,
		// Without a push URL every check is a no-op ping: no point spawning a process for it.
		enabled: (env) =>
			Object.entries(env).some(([k, v]) => k.startsWith('UPTIME_PUSH_') && Boolean(v)),
	},
]

export function isDue(job: ScheduledJob, minuteStartMs: number): boolean {
	const at = new Date(minuteStartMs)
	if (!job.minutes.includes(at.getUTCMinutes())) return false
	return job.hours === undefined || job.hours.includes(at.getUTCHours())
}

const MINUTE_MS = 60_000
// A paused process (laptop asleep, container frozen) that wakes up must not replay hours of
// ticks: past this many minutes behind, the older ones are dropped.
const MAX_CATCH_UP_MINUTES = 3

export interface SchedulerDeps {
	// Resolves with the exit code. Never rejects (a spawn error is a non-zero code).
	run: (job: ScheduledJob) => Promise<number>
	log: (line: string) => void
	env: Readonly<Record<string, string | undefined>>
	jobs?: readonly ScheduledJob[]
}

export function createScheduler(deps: SchedulerDeps) {
	const jobs = (deps.jobs ?? JOBS).filter((job) => job.enabled?.(deps.env) ?? true)
	const running = new Set<string>()
	let lastMinute: number | null = null

	function launch(job: ScheduledJob): void {
		// Never two runs of the same job at once: a slow run makes the next tick skip.
		if (running.has(job.name)) {
			deps.log(`[scheduler] ${job.name}: previous run still going, skipped`)
			return
		}
		running.add(job.name)
		deps.log(`[scheduler] ${job.name}: start`)
		deps
			.run(job)
			.then((code) => {
				deps.log(
					code === 0
						? `[scheduler] ${job.name}: done`
						: `[scheduler] ${job.name}: FAILED (exit ${code})`,
				)
			})
			.catch((error: unknown) => {
				deps.log(`[scheduler] ${job.name}: FAILED (${String(error)})`)
			})
			.finally(() => running.delete(job.name))
	}

	return {
		jobs,
		// Called often (every few seconds); fires each job once per matching UTC minute.
		tick(nowMs: number): void {
			const current = Math.floor(nowMs / MINUTE_MS) * MINUTE_MS
			if (lastMinute === null) {
				// First tick: do not fire for the minute we are already inside of.
				lastMinute = current
				return
			}
			const first = Math.max(lastMinute + MINUTE_MS, current - MAX_CATCH_UP_MINUTES * MINUTE_MS)
			for (let minute = first; minute <= current; minute += MINUTE_MS) {
				for (const job of jobs) if (isDue(job, minute)) launch(job)
			}
			lastMinute = Math.max(lastMinute, current)
		},
		isRunning: (name: string): boolean => running.has(name),
	}
}
