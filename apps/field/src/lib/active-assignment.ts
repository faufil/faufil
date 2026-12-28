// The last Assignment the server confirmed, persisted per device
// outside React (the same pattern as active-operation.ts/mission-context.ts/
// last-report.ts). `assignment.myCurrent` is paused offline, so MainTabs
// cannot tell "no Moyen" from "haven't heard back yet" from the query alone — the trap
// this file exists to close, one level up from assignment-presence.ts's own trap.
//
// Deliberately minimal: just enough to answer "does this Operation still have an
// assigned Moyen" while the live query is unsettled — never a stand-in for the full
// Assignment record, which MainTabs/AssetScreen keep reading from their own live query.
// No TTL/expiry: the server stays the sole authority (it already enforces
// the guards this local record could otherwise second-guess), so a stale local
// record can only produce a wrong *display*, never a wrong write to the database.
import AsyncStorage from '@react-native-async-storage/async-storage'

const STORAGE_KEY = 'faufil-field-active-assignment'

export interface PersistedAssignment {
	operationId: string
	assetId: string
}

export async function persistActiveAssignment(
	assignment: PersistedAssignment | null,
): Promise<void> {
	if (assignment) {
		await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(assignment))
	} else {
		await AsyncStorage.removeItem(STORAGE_KEY)
	}
}

export async function loadActiveAssignment(): Promise<PersistedAssignment | null> {
	try {
		const raw = await AsyncStorage.getItem(STORAGE_KEY)
		return raw ? (JSON.parse(raw) as PersistedAssignment) : null
	} catch {
		return null
	}
}

export interface AssignmentHeldInput {
	liveAssignment: unknown
	// Whether `assignment-presence.ts`'s `isAssignmentConfirmedAbsent` already says so for
	// the live query — taken as an input rather than recomputed from raw query flags, so a
	// caller that already derived it (MainTabs does, for `stopPositionTracking`) does so
	// once, not twice.
	confirmedAbsent: boolean
	// Whether a locally persisted Assignment exists *for the Operation currently being
	// rendered* — callers must already have scoped this (compare the persisted
	// `operationId` against the current one) before passing it in, since a persisted
	// Assignment from a different Operation is not a fallback for this one.
	hasPersistedAssignment: boolean
}

// The arbitration rule of offline mode: "une réponse vivante gagne toujours dès
// qu'elle arrive, et une absence confirmée l'efface". A settled live Assignment (present
// or confirmed absent) always overrides the local fallback; only while the live query has
// neither does the locally persisted record stand in. Pure and tested here, same
// precedent as assignment-presence.ts's own `isAssignmentConfirmedAbsent`.
export function resolveAssignmentHeld(input: AssignmentHeldInput): boolean {
	if (input.liveAssignment != null) return true
	if (input.confirmedAbsent) return false
	return input.hasPersistedAssignment
}
