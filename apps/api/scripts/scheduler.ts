// long-running scheduler for a self-hosted `docker compose` install.
// Runs the same standalone scripts the k3s CronJobs run, at the same UTC times; see
// src/scheduler/scheduler.ts for the table and the rules. One container of the api image.
//
//   pnpm --filter @faufil/api scheduler
//
// A job's output goes straight to this container's log (`./deploy/faufil logs scheduler`);
// a failing job is logged and never stops the loop or the other jobs.

import { spawn } from 'node:child_process'

import { createScheduler } from '../src/scheduler/scheduler'

const TICK_MS = 5_000

const scheduler = createScheduler({
	env: process.env,
	log: (line) => console.log(`${new Date().toISOString()} ${line}`),
	run: (job) =>
		new Promise<number>((resolve) => {
			// `pnpm run` from this package: the same entry the CronJobs reach with --filter.
			const child = spawn('pnpm', ['run', job.script], { stdio: 'inherit' })
			child.on('error', (error) => {
				console.error(`[scheduler] ${job.name}: cannot start: ${error.message}`)
				resolve(127)
			})
			child.on('exit', (code, signal) => resolve(code ?? (signal ? 128 : 1)))
		}),
})

console.log(
	`${new Date().toISOString()} [scheduler] started, ${scheduler.jobs.length} jobs: ${scheduler.jobs
		.map((j) => j.name)
		.join(', ')}`,
)

const timer = setInterval(() => scheduler.tick(Date.now()), TICK_MS)
scheduler.tick(Date.now())

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
	process.on(signal, () => {
		clearInterval(timer)
		process.exit(0)
	})
}
