// The ONLY place in the app that ends position tracking for real.
// Tracking used to end as a side effect of React's lifecycle: `usePositionTracking`
// called `locationProvider.stop()` from a `useEffect` cleanup, so anything that
// unmounted the tree ended the tracking the user had explicitly consented to
// (through the location disclosure), including Android destroying the Activity when the app
// is swiped from the recents list, which is not a decision the user made about
// tracking at all. The whole headless tracking machinery was short-circuited by that
// one line. "Who stops tracking, and when" is now an explicit contract with exactly
// three entries, all of them a real ending:
//
//   - `sign-out`        — the user logs out (useSignOut, the app's single logout door).
//   - `leave-operation` — the user leaves the Operation (MainTabs' "Quitter").
//   - `assignment-lost` — the User↔Asset Assignment is **confirmed** gone.
//
// That last one is the subtle one, and the trap this ticket explicitly warns about:
// `assignment.myCurrent` being invalidated (a PC status change fires
// `asset.updated`/`assignment.changed`) must NOT be mistaken for "no assignment".
// Only a settled query that resolved to nothing counts — see MainTabs, which is
// where that distinction is made, not here.
//
// Clearing the persisted active Operation is part of stopping, not a separate step:
// it is what the headless task (headless-task.ts) reads to decide whether to report
// at all, so leaving it behind would keep the background path alive against an
// Operation the user has left.
//
// The persisted Assignment (active-assignment.ts) is cleared here
// too, alongside the Operation: this is the one place a stop is an established fact
// (sign-out, leave-operation, or a *confirmed* assignment loss — never a query that
// simply hasn't answered yet), which is exactly the clearing this local record needs.
//
// A fourth entry, `local-wipe`: the first step of
// `wipeLocalData()` (wipe-local-data.ts), reached from the settings button, a
// `SESSION_REVOKED` response, or sign-out (which already reaches `stop-tracking` once
// itself, via `sign-out` — a second, harmless stop call from the wipe that follows).
//
// The persistent mission notification is torn
// down from here too: "visible if and only if the device is acquiring positions" only
// holds if every real ending of tracking cancels it, beyond the one
// (`useMissionNotification`'s own `operationId === null` effect) that happens to leave
// the screen mounted long enough to run. `leave-operation` and the back gesture both
// unmount MainTabs before that effect ever fires with the triggering value — this is
// the fix.
import { persistActiveAssignment } from './active-assignment'
import { persistActiveOperationId, persistActiveOperationName } from './active-operation'
import { logDiagnosticEvent } from './diagnostic-log'
import { locationProvider } from './location'
import { persistMissionContext } from './mission-context'
import { cancelMissionNotification } from './notifications'
import { forgetSosRecords } from './own-sos'
import { endPhoneMeasures } from './phone-measures'

export type StopTrackingReason =
	| 'sign-out'
	| 'leave-operation'
	| 'assignment-lost'
	| 'local-wipe'
	| 'operation-closed'
	| 'access-lost'

export async function stopPositionTracking(reason: StopTrackingReason): Promise<void> {
	// Carries the reason: a bare `location tracking stopped` made a field report unreadable.
	logDiagnosticEvent('info', `location tracking stopped (${reason})`)
	locationProvider.stop()
	// The phone measures stop too; sign-out and wipe drop their rows. Never throws.
	await endPhoneMeasures(reason === 'sign-out' || reason === 'local-wipe')
	// Best-effort, like every other AsyncStorage write on a departure path: a storage failure
	// must not leave the caller half-done. The native SDK is already stopped by this point.
	try {
		await persistActiveOperationId(null)
		await persistActiveOperationName(null)
		await persistActiveAssignment(null)
		await forgetSosRecords()
	} catch (error) {
		console.warn('[stopPositionTracking] clearing the active operation failed', error)
	}
	// Best-effort like the storage clears above, and for the same reason: notifee
	// being unavailable must not strand the caller (logout, leaving an Operation)
	// mid-departure. The native stop above has already happened either way.
	try {
		await cancelMissionNotification()
		await persistMissionContext(null)
	} catch (error) {
		console.warn('[stopPositionTracking] cancelling the mission notification failed', error)
	}
}
