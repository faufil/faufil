import type { BasemapId } from './basemap'

// An instance may serve its own style (FAUFIL_MAP_STYLE_URL on the
// server, the profile's `mapStyleUrl` on App Terrain). It only ever replaces « Rues »:
// every other basemap is still fetched from a third party.
const INSTANCE_BASEMAP_ID: BasemapId = 'streets'

// The basemap a device opens on before anyone picks one (a choice made by hand is
// kept per device). « Sobre » by default, « Rues » when the instance serves it, so a
// box without internet does not open on a blank map.
export function defaultBasemapId(hasInstanceStyle: boolean): BasemapId {
	return hasInstanceStyle ? INSTANCE_BASEMAP_ID : 'positron'
}

// Marked « En ligne » in the pickers: only worth saying when the instance has its own.
export function isThirdPartyBasemap(id: BasemapId, hasInstanceStyle: boolean): boolean {
	return hasInstanceStyle && id !== INSTANCE_BASEMAP_ID
}

// The basemap the map draws once `failedId` failed to load this session: « Rues » in
// place of the chosen one when the instance serves it. The stored choice is untouched.
export function shownBasemapId(
	selectedId: BasemapId,
	failedId: BasemapId | null,
	hasInstanceStyle: boolean,
): BasemapId {
	return hasInstanceStyle && failedId === selectedId ? INSTANCE_BASEMAP_ID : selectedId
}
