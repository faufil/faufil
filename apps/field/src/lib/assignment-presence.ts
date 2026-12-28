// "does this crew have a Moyen?" has THREE answers, not two, and
// conflating the third with the second is what turns a harmless refetch into a
// tracking outage.
//
// `assignment.myCurrent` is invalidated live on every `asset.updated` /
// `assignment.changed` event (MainTabs' realtime handler) — a PC merely changing
// the Moyen's status re-fires it. During that window the query is in flight and
// its data is not an answer. Only a settled query that came back with nothing is
// a confirmed absence, and only a confirmed absence may end position tracking
// (stop-tracking.ts's `assignment-lost`).
//
// Pure and shaped after react-query's own flags rather than taking the query
// result object, so the rule is testable without rendering a screen or standing
// up a QueryClient — same precedent as unavailable-banner.ts's `isMoyenUnavailable`.
export interface AssignmentQueryState {
	// The query has resolved successfully at least once (`isSuccess`). False while
	// loading, and while an error left it with nothing to show.
	loaded: boolean
	// A request is in flight right now (`isFetching`) — including a background
	// refetch that still holds the previous data.
	fetching: boolean
	// The settled value: an Assignment, or null/undefined for none.
	assignment: unknown
}

export function isAssignmentConfirmedAbsent(state: AssignmentQueryState): boolean {
	if (!state.loaded) return false
	if (state.fetching) return false
	return state.assignment == null
}
