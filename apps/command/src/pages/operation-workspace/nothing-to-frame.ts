import type { OperationPerimeter } from '@faufil/domain'

// Nothing on the Opération says where it is: no Périmètre, no Moyen position, no
// POI with coordinates. `undefined` lists are still loading, which is not "nothing" yet.
export function hasNothingToFrame({
	perimeter,
	positions,
	pois,
}: {
	perimeter: OperationPerimeter | null | undefined
	positions: readonly unknown[] | undefined
	pois: readonly { lat: number | null; lon: number | null }[] | undefined
}): boolean {
	if (perimeter || positions === undefined || pois === undefined) return false
	return positions.length === 0 && pois.every((poi) => poi.lat === null || poi.lon === null)
}
