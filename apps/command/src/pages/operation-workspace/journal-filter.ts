// Pure state ↔ `logEntry.list` filter translation for the Journal panel's
// Filtrer menu, kept out of the JSX (same "extract the logic, test that" convention as
// map-search-filter.ts / datetime-local.ts) rather than inlined and eyeballed.
//
// `LogEntryFilter` (packages/domain) is the wire shape the server actually reads; this
// module's `JournalFilterState` is the UI's own shape (arrays the checkboxes toggle,
// `Date | null` the datetime-local inputs toggle) — kept distinct so the component never
// has to reason about "is this axis omitted or empty" itself.
import type {
	LogEntryFilter,
	LogEntryKind,
	LogEntryLevel,
	LogEntryTargetType,
} from '@faufil/domain'

export type JournalFilterState = {
	levels: LogEntryLevel[]
	includeNoLevel: boolean
	kinds: LogEntryKind[]
	targetTypes: LogEntryTargetType[]
	includeNoTarget: boolean
	from: Date | null
	to: Date | null
}

export const EMPTY_JOURNAL_FILTER: JournalFilterState = {
	levels: [],
	includeNoLevel: false,
	kinds: [],
	targetTypes: [],
	includeNoTarget: false,
	from: null,
	to: null,
}

// One count per menu section (Niveau / Nature / Cible / Période), not per checked box —
// the Filtrer button badge reads "how many axes narrow the view", not "how many boxes
// are ticked". Search is a separate control, not counted here.
export function countActiveJournalFilterAxes(state: JournalFilterState): number {
	let count = 0
	if (state.levels.length > 0 || state.includeNoLevel) count++
	if (state.kinds.length > 0) count++
	if (state.targetTypes.length > 0 || state.includeNoTarget) count++
	if (state.from || state.to) count++
	return count
}

// undefined when every axis (and the search query) is empty, so an unfiltered panel
// sends `logEntry.list` the exact same input it sent before filters existed: the server's own
// backward-compatibility guarantee (packages/shared/src/routers/log-entry.ts).
export function toLogEntryFilter(
	state: JournalFilterState,
	query: string,
): LogEntryFilter | undefined {
	const filter: LogEntryFilter = {}
	if (state.levels.length > 0) filter.levels = state.levels
	if (state.includeNoLevel) filter.includeNoLevel = true
	if (state.kinds.length > 0) filter.kinds = state.kinds
	if (state.targetTypes.length > 0) filter.targetTypes = state.targetTypes
	if (state.includeNoTarget) filter.includeNoTarget = true
	if (state.from) filter.from = state.from
	if (state.to) filter.to = state.to
	const trimmed = query.trim()
	if (trimmed) filter.q = trimmed

	return Object.keys(filter).length > 0 ? filter : undefined
}

// Checkbox-list toggle shared by the Niveau/Nature/Cible sections — add if absent,
// remove if present.
export function toggleInArray<T>(list: readonly T[], value: T): T[] {
	return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}
