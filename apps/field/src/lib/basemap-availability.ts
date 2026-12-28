import type { MapStyleId } from './map-styles'

// Which basemaps can be shown right now. Online, all of them. Offline,
// only one: the basemap of the Opération's offline map when one is ready, otherwise the
// one already on screen (whatever MapLibre's ambient cache kept of it). The map shows
// that basemap even when another one is chosen, so it never goes blank; the stored
// choice is left alone and comes back with the network.
export interface BasemapAvailability {
	// The basemap the map actually draws.
	shownStyleId: MapStyleId
	// Offline only: the single basemap still available. Null online.
	offlineStyleId: MapStyleId | null
}

export function basemapAvailability(
	selectedStyleId: MapStyleId,
	offline: boolean,
	packStyleId: MapStyleId | null,
): BasemapAvailability {
	if (!offline) return { shownStyleId: selectedStyleId, offlineStyleId: null }
	const offlineStyleId = packStyleId ?? selectedStyleId
	return { shownStyleId: offlineStyleId, offlineStyleId }
}

export function isBasemapAvailable(
	availability: BasemapAvailability,
	styleId: MapStyleId,
): boolean {
	return availability.offlineStyleId === null || availability.offlineStyleId === styleId
}
