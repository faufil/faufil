// « Nouvelle tournée »: the crew touches POI in order and each one goes last in its
// Tournée. Pure, so what a tap does and what « Retirer le dernier » takes back are tested here.

interface TourRow {
	assetId: string
	head: { poiId: string | null } | null
	stops: readonly { id: string; poiId: string }[]
}

export type TapOutcome =
	| 'add'
	// Already in this Moyen's Tournée (planned, its trip in progress, or on its way): no change.
	| 'inMine'
	// A POI is in a single Tournée: « Déjà dans une autre tournée ».
	| 'inOther'

export function holds(tour: TourRow, poiId: string) {
	return tour.head?.poiId === poiId || tour.stops.some((stop) => stop.poiId === poiId)
}

export function tapOutcome(
	tours: readonly TourRow[],
	assetId: string,
	poiId: string,
	queued: ReadonlySet<string>,
): TapOutcome {
	if (queued.has(poiId)) return 'inMine'
	const owner = tours.find((tour) => holds(tour, poiId))
	if (!owner) return 'add'
	return owner.assetId === assetId ? 'inMine' : 'inOther'
}

// The last point added from this sheet that is still planned: never one added before, or by the
// PC, and never one the PC removed meanwhile.
export function lastAddedStop(added: readonly string[], plannedStopIds: readonly string[]) {
	const planned = new Set(plannedStopIds)
	for (let index = added.length - 1; index >= 0; index--) {
		const id = added[index]
		if (id && planned.has(id)) return id
	}
	return null
}

// « Créer une tournée » and « Commencer une tournée » only while the Moyen has no planned POI.
// A trip in progress alone is no Tournée: the points go after it.
export function hasPlannedStops(tours: readonly TourRow[], assetId: string | null) {
	return tours.some((tour) => tour.assetId === assetId && tour.stops.length > 0)
}
