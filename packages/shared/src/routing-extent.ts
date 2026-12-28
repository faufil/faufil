import { orsCoverageExtent } from './routing'

// Whether a point lies outside the extent the ORS instance serves. Only when the instance
// declares it (`ORS_COVERAGE_EXTENT`); unknown extent = no claim. ORS fails a whole matrix
// (6010) for a single such point, so the Répartition keeps it out of the request: a POI is
// left unassigned, a Moyen is excluded on its own.
export function isOutsideRoutingExtent(point: { lat: number; lon: number }): boolean {
	const extent = orsCoverageExtent
	if (!extent) return false
	return (
		point.lon < extent.west ||
		point.lon > extent.east ||
		point.lat < extent.south ||
		point.lat > extent.north
	)
}
