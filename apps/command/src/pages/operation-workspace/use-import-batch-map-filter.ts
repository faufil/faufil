import { useMemo } from 'react'

import type { RouterOutputs } from '@/lib/trpc'

type Poi = RouterOutputs['poi']['list'][number]
type Zone = RouterOutputs['zone']['list'][number]

// A Lot d'import masqué localement filters the map's own
// entity layers only; every panel (POI list, search bar) keeps reading the
// unfiltered `pois`/`zones` operation-map.tsx already has, per that ADR's own
// rule ("le masquage local filtre les entités par importBatchId dans les
// couches carte du workspace ; les panneaux continuent de tout montrer").
export function useImportBatchMapFilter({
	pois,
	zones,
	hiddenBatchIds,
}: {
	pois: Poi[] | undefined
	zones: Zone[] | undefined
	hiddenBatchIds: ReadonlySet<string>
}) {
	const mapVisiblePois = useMemo(
		() =>
			(pois ?? []).filter((poi) => !poi.importBatchId || !hiddenBatchIds.has(poi.importBatchId)),
		[pois, hiddenBatchIds],
	)
	const mapVisibleZones = useMemo(
		() =>
			(zones ?? []).filter(
				(zone) => !zone.importBatchId || !hiddenBatchIds.has(zone.importBatchId),
			),
		[zones, hiddenBatchIds],
	)
	return { mapVisiblePois, mapVisibleZones }
}
