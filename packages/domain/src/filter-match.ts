// Small predicates for client-side list filters (`matchesLogEntryFilter`). Each one
// treats an absent constraint as "match everything".

// An empty or absent set means "no constraint".
export function matchesSet<T>(value: T, allowed: readonly T[] | undefined): boolean {
	return !allowed || allowed.length === 0 || allowed.includes(value)
}

// Like `matchesSet`, but a null value only passes a non-empty set when `includeNull` is set.
export function matchesNullableSet<T>(
	value: T | null,
	allowed: readonly T[] | undefined,
	includeNull: boolean | undefined,
): boolean {
	if (!allowed || allowed.length === 0) return true
	return value === null ? includeNull === true : allowed.includes(value)
}

// Inclusive bounds on both ends.
export function matchesDateRange(
	value: Date,
	from: Date | undefined,
	to: Date | undefined,
): boolean {
	return !(from && value < from) && !(to && value > to)
}

// Case-insensitive substring in any of the given fields (null fields never match).
export function matchesText(fields: readonly (string | null)[], q: string | undefined): boolean {
	if (!q) return true
	const needle = q.toLowerCase()
	return fields.some((field) => field?.toLowerCase().includes(needle) === true)
}
