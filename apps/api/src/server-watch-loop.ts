// The once-a-minute loop of what the server must notice by itself, on
// the model of server-metrics-sampler.ts: the API runs as a single replica, so one
// timer is enough. It escalates Alertes nobody took charge of and evaluates the
// Sorties en solo: Check-in deadlines, signal loss and low battery (`WATCH_TASKS`). A task that throws is
// logged and never stops the others nor the next tick.
import { escalateDueAlerts, evaluateSoloOutings } from '@faufil/shared'

export const SERVER_WATCH_INTERVAL_MS = 60_000

export interface WatchTask {
	name: string
	run: (now: Date) => Promise<unknown>
}

export const WATCH_TASKS: readonly WatchTask[] = [
	{ name: 'alert-escalation', run: escalateDueAlerts },
	// Check-in deadlines, signal loss and low battery of the Sorties en solo.
	{ name: 'solo-outing-deadlines', run: evaluateSoloOutings },
]

export function createWatchTick(
	tasks: readonly WatchTask[],
	deps: {
		now: () => Date
		log: (message: string, error?: unknown) => void
	},
): () => Promise<void> {
	let running = false
	return async () => {
		// A slow pass must not overlap the next one.
		if (running) return
		running = true
		try {
			const now = deps.now()
			for (const task of tasks) {
				try {
					await task.run(now)
				} catch (error) {
					deps.log(`[server-watch] ${task.name} failed`, error)
				}
			}
		} finally {
			running = false
		}
	}
}

export function startServerWatchLoop(): () => void {
	const tick = createWatchTick(WATCH_TASKS, {
		now: () => new Date(),
		log: (message, error) => console.error(message, error),
	})
	void tick()
	const timer = setInterval(() => void tick(), SERVER_WATCH_INTERVAL_MS)
	timer.unref()
	return () => clearInterval(timer)
}
