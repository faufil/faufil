// A matrix bigger than ORS's `maximum_routes` (sources × destinations per request) is
// cut into blocks instead of raising the limit. Only the requested rows (`sources`) and
// columns (`destinations`), indices into the locations, every location by default.
// Destinations are never split unless a single row would exceed the limit.
export function planMatrixBlocks(
	size: number,
	maxRoutes: number,
	sources: readonly number[] = range(size),
	destinations: readonly number[] = range(size),
): { sources: number[]; destinations: number[] }[] {
	if (sources.length === 0 || destinations.length === 0) return []
	const columns = Math.min(destinations.length, maxRoutes)
	const rows = Math.max(1, Math.floor(maxRoutes / columns))
	const blocks: { sources: number[]; destinations: number[] }[] = []
	for (let rowStart = 0; rowStart < sources.length; rowStart += rows) {
		for (let columnStart = 0; columnStart < destinations.length; columnStart += columns) {
			blocks.push({
				sources: sources.slice(rowStart, rowStart + rows),
				destinations: destinations.slice(columnStart, columnStart + columns),
			})
		}
	}
	return blocks
}

function range(size: number): number[] {
	return Array.from({ length: size }, (_, index) => index)
}
