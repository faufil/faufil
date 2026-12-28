// The headless task's mission context, paced.
//
// `location` fires on every GPS fix (up to one a second on the move), and each one used
// to ask the server for the mission context, none waiting for the previous: a phone with
// no answer from the server piled up one 15 s request per second. Now at most one
// request is in flight, and a new one starts at most once per heartbeat interval,
// counted from the start of the previous attempt, failed or not. A fix in between gets
// the last persisted context, so the distance still follows every fix. Kept in memory:
// it lives as long as the headless JS process, and a fresh process may ask once straight
// away.
import { HEARTBEAT_INTERVAL_SECONDS } from './location/heartbeat-interval'
import type { LocationReading } from './location/types'
import { loadMissionContext, persistMissionContext } from './mission-context'
import type { MissionContext } from './notifications/mission-notification'
import { createRequestPacer } from './request-pacer'

// The pacing itself is shared with the background destination refresh.
const pacer = createRequestPacer(HEARTBEAT_INTERVAL_SECONDS * 1000)
// The newest fix seen, so the fix that waited on the server does not draw an older
// distance over the ones that arrived meanwhile.
let latestReading: LocationReading | null = null

export function rememberReading(reading: LocationReading): void {
	latestReading = reading
}

export function newestReading(fallback: LocationReading): LocationReading {
	return latestReading ?? fallback
}

// The server's context when a request is due and succeeds, otherwise the last persisted one.
export async function currentMissionContext(
	operationId: string,
	query: (input: { operationId: string }) => Promise<MissionContext>,
): Promise<MissionContext | null> {
	const stored = await loadMissionContext()
	try {
		const fresh = await pacer.run(async () => {
			const context = await query({ operationId })
			await persistMissionContext(context)
			return context
		})
		return fresh ? fresh.value : stored
	} catch {
		// Offline / transient: keep whatever context was last persisted.
		return stored
	}
}

// Test-only reset: the pacing above is module state, shared across a test file.
export function __resetMissionContextRefreshForTests(): void {
	pacer.reset()
	latestReading = null
}
