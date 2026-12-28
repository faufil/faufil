// The trap the ADR calls central: **wiring `onlineManager` does not
// remove the indefinite spinner, it disguises it.**
//
// A query with no Liaison goes to `fetchStatus: 'paused'` and stays `isPending: true`.
// A screen that reads only that boolean draws exactly the same turning circle it drew
// before — now on a request that was never even sent. Every affected screen therefore
// has to read `fetchStatus` alongside `status` and tell three situations apart:
//
//   - it is loading normally;
//   - it is paused for want of Liaison — nothing is in flight, waiting will not help;
//   - it failed — say what is missing and offer a way to retry.
//
// Pure and React-free so the rule is asserted once here rather than re-derived (and
// re-argued) on the map, the "Moi" tab and the crew list.
export type QueryLoadState = 'ready' | 'loading' | 'paused' | 'error'

// Only the two fields the decision rests on — every react-query result satisfies this
// structurally, so callers pass the query object straight in.
export interface QueryLoadInput {
	status: 'pending' | 'success' | 'error'
	fetchStatus: 'fetching' | 'paused' | 'idle'
}

export function resolveQueryLoadState(query: QueryLoadInput): QueryLoadState {
	// An error wins over everything: a failed refetch that still holds previous data is
	// exactly the case where a screen must stop pretending, because what it shows is no
	// longer known to be current.
	if (query.status === 'error') return 'error'
	// Data in hand ⇒ show it. A background refetch (fetching, or even paused because
	// the Liaison dropped mid-flight) is not a reason to hide what we already know —
	// that is what the Fraîcheur marking is for, per entity.
	if (query.status === 'success') return 'ready'
	// Pending from here on: nothing to show yet.
	if (query.fetchStatus === 'paused') return 'paused'
	return 'loading'
}
