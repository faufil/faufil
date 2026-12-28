// The ordering rules for a Type catalog, as pure functions so they can
// be exercised without a database. Shared deliberately: the Asset Type and Zone Type
// catalogs reorder by the same contract and must not re-derive it.

export interface ReorderValidationFailure {
	reason: 'unknown-id' | 'missing-id' | 'duplicate-id'
	// The offending ids, so the caller can say *which* rather than just "invalid".
	ids: string[]
}

// A reorder submits the **complete ordered list of ids** for one
// scope (an Organization for a Template catalog, an Operation for a Type one), never a
// "move X to index Y". Submitting the whole list makes the write idempotent, turns a
// lost concurrent write into a readable last-writer-wins instead of a silent
// interleave, and keeps any interval arithmetic off the server.
//
// The flip side is that the list has to be exactly the scope's own set: no additions,
// no omissions, no repeats. Anything else means the client was working from a stale or
// foreign view, and applying it would silently drop or invent order.
export function validateReorder(
	submittedIds: string[],
	scopeIds: string[],
): ReorderValidationFailure | null {
	const duplicates = submittedIds.filter((id, index) => submittedIds.indexOf(id) !== index)
	if (duplicates.length > 0) {
		return { reason: 'duplicate-id', ids: [...new Set(duplicates)] }
	}

	const scope = new Set(scopeIds)
	const unknown = submittedIds.filter((id) => !scope.has(id))
	if (unknown.length > 0) return { reason: 'unknown-id', ids: unknown }

	const submitted = new Set(submittedIds)
	const missing = scopeIds.filter((id) => !submitted.has(id))
	if (missing.length > 0) return { reason: 'missing-id', ids: missing }

	return null
}

// A full renumber to a dense `0..n-1`, not a sparse or fractional
// index. At a handful of rows per catalog, edited rarely and by one administrator at a
// time, this is trivial and atomic; a fractional index would buy a rebalancing routine
// and a tie-break convention nothing here needs.
export function renumber(orderedIds: string[]): { id: string; position: number }[] {
	return orderedIds.map((id, index) => ({ id, position: index }))
}

// A newly created row goes to the end. `positions` is whatever
// the scope currently holds; an empty catalog starts at 0.
export function nextPosition(positions: number[]): number {
	if (positions.length === 0) return 0
	return Math.max(...positions) + 1
}
