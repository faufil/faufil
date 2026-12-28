// Work launched in the background (fire-and-forget after a mutation, the solo
// outing sweep, the MQTT position pipeline) used to fail into `console.error` only: the
// error reached the server log and never GlitchTip. Every such failure now goes through
// here, which logs it and hands it to a reporter the API plugs in at startup
// (`apps/api/src/monitoring.ts`). Without a reporter (tests, scripts, no DSN) only the log
// line is written.
//
// `label` is a fixed string naming the task, and `ids` holds internal identifiers only: no
// coordinate, no name, no free text. The reporter receives them as they are.

/** Internal identifiers that locate a failure (Asset, POI, Operation...). Nothing else. */
export type BackgroundTaskIds = Readonly<Record<string, string | null | undefined>>

export interface BackgroundFailure {
	readonly label: string
	readonly ids: BackgroundTaskIds
	readonly error: unknown
}

export type BackgroundFailureReporter = (failure: BackgroundFailure) => void

/** A label is reported at most once per this window; every failure is still logged. */
export const BACKGROUND_REPORT_INTERVAL_MS = 60_000

let reporter: BackgroundFailureReporter | null = null
const lastReportedAt = new Map<string, number>()

/**
 * Plugs the reporter in (the API does it once at startup). `null` unplugs it. Also resets
 * the once-per-minute memory, so a test starts from a clean slate.
 */
export function setBackgroundFailureReporter(fn: BackgroundFailureReporter | null): void {
	reporter = fn
	lastReportedAt.clear()
}

/**
 * Records a failure already caught in a `try`: one log line, and at most one report per
 * `label` per minute, so an ORS or database outage doesn't send one report per position.
 * Never throws, even when the reporter does.
 */
export function reportBackgroundFailure(
	label: string,
	ids: BackgroundTaskIds,
	error: unknown,
): void {
	console.error(`[background] ${label} failed`, ids, error)
	if (!reporter) return
	const now = Date.now()
	const last = lastReportedAt.get(label)
	if (last !== undefined && now - last < BACKGROUND_REPORT_INTERVAL_MS) return
	lastReportedAt.set(label, now)
	try {
		reporter({ label, ids, error })
	} catch (reporterError) {
		console.error('[background] failure reporter threw', reporterError)
	}
}

/**
 * Runs `task` and records its failure instead of propagating it. The returned promise
 * always resolves: a caller may `await` it (the work must be done before going on, but
 * its failure must not fail the caller) or `void` it (fire-and-forget).
 */
export async function runInBackground(
	label: string,
	ids: BackgroundTaskIds,
	task: () => unknown,
): Promise<void> {
	try {
		await task()
	} catch (error) {
		reportBackgroundFailure(label, ids, error)
	}
}
