import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import {
	type PersistedAssignment,
	loadActiveAssignment,
	persistActiveAssignment,
	resolveAssignmentHeld,
} from '../lib/active-assignment'
import { isAssignmentConfirmedAbsent } from '../lib/assignment-presence'
import { isNoAssetAnswered } from '../lib/no-asset'
import { stopPositionTracking } from '../lib/stop-tracking'
import { useTRPC } from '../lib/trpc'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'

// Return type left to inference (not a hand-written interface): `assignment`'s shape
// comes straight from `assignment.myCurrent`'s own tRPC output, and re-declaring it
// against `RouterOutputs` produces a second, structurally-identical-but-unrelated type
// TypeScript won't unify with the query's own inferred one.
//
// Extracted from MainTabs.tsx — "does this crew currently hold a Moyen", and
// everything that question needs: the live `assignment.myCurrent` query, the
// AsyncStorage fallback that stands in while it's unsettled, the
// effect keeping that fallback current, the "confirmed absence" rule that ends
// tracking, and the realtime invalidation that keeps the live query from going
// stale behind a reassignment/status change the PC makes.
export function useCurrentAssignment(operationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const myCurrentQuery = trpc.assignment.myCurrent.queryOptions(
		{ operationId },
		{ refetchInterval: (query) => (query.state.data ? false : 15_000) },
	)
	const myCurrent = useQuery(myCurrentQuery)
	const {
		data: assignment,
		isSuccess: assignmentLoaded,
		isFetching: assignmentFetching,
	} = myCurrent

	// The trap this ticket names explicitly. `assignment` alone cannot tell "the
	// crew genuinely has no Moyen" from "we haven't heard back yet": the
	// `asset.updated`/`assignment.changed` handler below invalidates this very query on
	// every PC-side status change, and stopping tracking on that transient would
	// reproduce the 14-minute hole under a different name. The rule itself lives in
	// assignment-presence.ts, where it is unit-tested.
	const assignmentConfirmedAbsent = isAssignmentConfirmedAbsent({
		loaded: assignmentLoaded,
		fetching: assignmentFetching,
		assignment,
	})

	// The last Assignment the server confirmed for THIS device, read
	// once at mount (AsyncStorage, fast — not the network round-trip
	// `assignment.myCurrent` needs). Falls back to "none" (not "unknown") while the read
	// is in flight: the same brief, self-healing window the online case already has
	// below, never the indefinite one offline used to produce.
	const [persistedAssignment, setPersistedAssignment] = useState<PersistedAssignment | null>(null)
	useEffect(() => {
		void loadActiveAssignment().then(setPersistedAssignment)
	}, [])

	// The arbitration this hook exists for: a live Assignment always
	// wins once settled; only while it hasn't (offline, cold start) does a locally
	// persisted one for THIS Operation stand in (never one from a different Operation —
	// an earlier shift, a different device profile). See resolveAssignmentHeld's own
	// doc comment (active-assignment.ts) for the exact rule.
	const assignmentHeld = resolveAssignmentHeld({
		liveAssignment: assignment,
		confirmedAbsent: assignmentConfirmedAbsent,
		hasPersistedAssignment: persistedAssignment?.operationId === operationId,
	})

	// Keeps the local record current the moment the live query settles with an answer —
	// including a *different* Assignment than the one cached (a reassignment while
	// online), which replaces it immediately, same as the live query always winning in
	// `resolveAssignmentHeld` above. Clearing is not this effect's job: only
	// `stopPositionTracking` (on `assignmentConfirmedAbsent` below, sign-out, or
	// leave-operation) clears it, on an established fact.
	useEffect(() => {
		if (!assignment) return
		void persistActiveAssignment({ operationId, assetId: assignment.assetId })
	}, [assignment, operationId])

	// The third and last deliberate ending of tracking (stop-tracking.ts). Passing
	// `null` to `usePositionTracking` no longer stops the native SDK — by design, so a
	// transient `operationId` flip can't — which means a confirmed loss of the Assignment
	// has to say so out loud. Fires only on the settled-and-empty state computed above,
	// so an invalidation-driven refetch never reaches it. The record read at mount goes too.
	useEffect(() => {
		if (!assignmentConfirmedAbsent) return
		setPersistedAssignment(null)
		void stopPositionTracking('assignment-lost')
	}, [assignmentConfirmedAbsent])

	// `assignment.myCurrent` (this hook's tracking gate, and the AssetScreen "Me"
	// tab's whole content — asset name/type/status/team) stops polling once a Moyen is
	// assigned (the refetchInterval above), so a PC reassigning the crew or changing this
	// Asset's Status would otherwise not surface until a remount. This is what keeps it
	// live after assignment: a reassignment (`assignment.changed`) or a change to any
	// Asset (`asset.updated`/`.deleted` — resolved down to *this* user's own Asset by the
	// query itself on refetch) invalidates it. Reads off the single merged
	// field channel (`FieldRealtimeProvider`, mounted by `MainTabs`) instead of its own
	// `realtime.subscribe` subscription; still AppState-gated exactly as before, just now
	// via that shared connection's own `enabled: appActive`.
	useFieldRealtimeEvent((event) => {
		if (
			event.type === 'assignment.changed' ||
			event.type === 'asset.updated' ||
			event.type === 'asset.deleted'
		) {
			queryClient.invalidateQueries({ queryKey: myCurrentQuery.queryKey })
		}
	})

	// « SOS » and « Partir en solo » are hidden on this answer only.
	return { assignment, assignmentHeld, noAsset: isNoAssetAnswered(myCurrent, assignmentHeld) }
}
