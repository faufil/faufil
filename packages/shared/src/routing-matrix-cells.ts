import type { MatrixLocation } from './routing-matrix'

// One ORS matrix cell: a travel time or a distance, `null` when there is no path.
export function parseCell(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

// When every point of a request is at the same place, ORS answers `null` cells,
// which the engine reads as "no path": a Moyen standing on the POI lost it to another one.
// Two points at the same coordinates are 0 s and 0 m apart, whatever ORS said.
export function zeroCoincidentCells(
	locations: readonly MatrixLocation[],
	durations: (number | null)[][],
	distances: (number | null)[][],
): void {
	for (const [row, from] of locations.entries()) {
		for (const [column, to] of locations.entries()) {
			if (from.lat !== to.lat || from.lon !== to.lon) continue
			const durationLine = durations[row]
			const distanceLine = distances[row]
			if (durationLine) durationLine[column] = 0
			if (distanceLine) distanceLine[column] = 0
		}
	}
}
