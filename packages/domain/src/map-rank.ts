import { haversineDistanceMeters } from './geo'

export interface RankedMapItem<T> {
	item: T
	// Straight-line distance from the device; null without a position.
	distanceMeters: number | null
}

// App Terrain's search lists the nearest first. Without a position (location
// refused, no fix yet), the same list is sorted by name and carries no distance, so
// nothing has to be special-cased downstream. Capped after sorting, never before.
export function rankByDistance<T extends { name: string; lat: number; lon: number }>(
	items: T[],
	from: { lat: number; lon: number } | null | undefined,
	max: number,
	locale: string,
): RankedMapItem<T>[] {
	if (!from) {
		return [...items]
			.sort((a, b) => a.name.localeCompare(b.name, locale, { sensitivity: 'base' }))
			.slice(0, max)
			.map((item) => ({ item, distanceMeters: null }))
	}
	return items
		.map((item) => ({ item, distanceMeters: haversineDistanceMeters(from, item) }))
		.sort((a, b) => a.distanceMeters - b.distanceMeters)
		.slice(0, max)
}
