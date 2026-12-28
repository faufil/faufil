// Counts the snapshot's categories for the side list. Loading it:
// catalog-query.ts.

import type { SuggestionKind } from './search'
import type { Snapshot } from './snapshot'

// Categories present among the kinds this user may add, with their entry
// counts, in a stable order, for the side list.
export function countCatalogCategories(
	snapshot: Pick<Snapshot, 'entries'>,
	kinds?: readonly SuggestionKind[],
): Array<{ category: string; count: number }> {
	const counts = new Map<string, number>()
	for (const entry of snapshot.entries) {
		if (kinds && !kinds.includes(entry.kind)) continue
		counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1)
	}
	return [...counts.entries()]
		.map(([category, count]) => ({ category, count }))
		.sort((a, b) => a.category.localeCompare(b.category))
}
