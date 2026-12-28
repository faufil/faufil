import { type QueryLoadInput, resolveQueryLoadState } from './query-load-state'

// What the map knows about the user's own Assignment. "No answer yet" and
// "no Moyen" are different states: before the first answer of `assignment.myCurrent`
// the data is `undefined`, and reading that as "no Moyen" showed the final
// « Aucun moyen affecté » to people who had one.
export type AssignmentState = 'loading' | 'paused' | 'error' | 'none' | 'assigned'

export function resolveAssignmentState(query: QueryLoadInput & { data: unknown }): AssignmentState {
	// Unlike the usual "error wins", a known answer stays on screen when a refresh
	// fails or pauses: `null` is the server saying "no Moyen", `undefined` means it has
	// not answered yet. The map's Fraîcheur marking covers the staleness.
	if (query.data !== undefined) return query.data === null ? 'none' : 'assigned'
	const loadState = resolveQueryLoadState(query)
	return loadState === 'ready' ? 'none' : loadState
}
