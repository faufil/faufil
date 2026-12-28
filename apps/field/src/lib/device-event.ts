// The App Terrain's own "here is what my device just did" channel into the Operation
// Journal — a heartbeat tick, a motion-state transition, a connectivity change.
//
// Lives here rather than inside transistorsoft-provider.ts because it has two callers
// with nothing else in common: the provider (app alive, React tree mounted) and
// headless-task.ts (JS process restarted by the OS with no React tree at all). Both had
// their own copy on the first pass, and the copies had already diverged — one dropped a
// 0% battery reading, the other labelled every `location` event as a heartbeat.
//
// Everything it needs is therefore read from persisted storage (AsyncStorage/Keychain,
// all plain functions rather than hooks), the same sources the headless task uses, for
// the same reason: the moment this matters most is the moment there is no React tree to
// ask.
//
// This is NOT the position pipeline. Positions are uploaded by the SDK's
// own native HTTP service precisely because the OS freezes the JS thread in the
// background; nothing here is on that path, and a report that never leaves the device
// costs a missing Journal line, never a missing position.
import type { FieldDeviceEventCode } from '@faufil/domain'
import { loadActiveOperationId } from './active-operation'
import { getAuthToken, loadCachedToken } from './auth-client'
import { fieldDebugLog } from './location/debug-log'
import type { LocationReading } from './location/types'
import { loadStoredSelection, resolveProfile } from './server-profile'
import { createFieldTrpcClient } from './trpc'

// Takes an already-mapped `LocationReading`, not the SDK's raw `Location`: both callers
// hold one already, and depending on the provider's `toReading` here would close an
// import cycle (the provider is itself a caller).
//
// Best-effort by construction: no queue, no retry. A device event describes a moment,
// and a stale one replayed hours later would be worse than none — the Journal is an
// ordered account of what happened, not an inbox.
export async function reportDeviceEvent(
	code: FieldDeviceEventCode,
	reading?: LocationReading,
): Promise<void> {
	try {
		const operationId = await loadActiveOperationId()
		if (!operationId) return

		// The in-memory token cache is empty in a freshly (re)started process — App.tsx
		// awaits this same call at boot, but a headless restart never runs App.tsx.
		await loadCachedToken()
		const token = getAuthToken()
		if (!token) return

		const profile = resolveProfile(await loadStoredSelection())
		await createFieldTrpcClient(profile).field.reportDeviceEvent.mutate({
			operationId,
			code,
			location: reading
				? {
						lat: reading.lat,
						lon: reading.lon,
						accuracy: reading.accuracy,
						// `?? undefined`, not `|| undefined`: 0% is a real battery reading, and
						// the one an operator most wants to see on a heartbeat line.
						batteryLevel: reading.batteryLevel ?? undefined,
						capturedAt: reading.capturedAt,
					}
				: undefined,
		})
	} catch (error) {
		// Deliberately NOT `console.warn`: diagnostic-log.ts captures
		// console.error/warn unconditionally into a 500-entry ring buffer, and being
		// offline is the normal case here (FIELD_CONNECTIVITY_LOST in particular can
		// essentially only fail). Warning would evict the real diagnostic history with the
		// one failure that carries no information.
		fieldDebugLog(`Événement terminal ${code} non remonté : ${String(error)}`)
	}
}
