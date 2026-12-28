// The snapshot holds thousands of entries: the app loads it on demand,
// outside the main bundle, once per session.

import type { Snapshot } from './snapshot'

function loadCatalogSnapshot(): Promise<Snapshot> {
	return import('./snapshot.json').then((module) => module.default as Snapshot)
}

// Tests seed `queryKey` with a shorter catalog.
export const catalogSnapshotQuery = {
	queryKey: ['layer-catalog-snapshot'],
	queryFn: loadCatalogSnapshot,
	staleTime: Number.POSITIVE_INFINITY,
}
