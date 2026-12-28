import { toHexPalette } from '@faufil/design-tokens'

import type { MapStyleId } from '../lib/map-styles'
import { DARK_BASEMAPS } from './map-colors'
import { themeColors } from './tokens'

/** The frame of the offline map's zone and its casing; the casing color also writes on the frame. */
export interface OfflineZoneInk {
	frame: string
	casing: string
}

const ON_LIGHT_BASEMAP: OfflineZoneInk = {
	frame: toHexPalette().primary[500],
	casing: themeColors.light.card,
}
const ON_DARK_BASEMAP: OfflineZoneInk = {
	frame: themeColors.dark.primary,
	casing: themeColors.dark.background,
}

/**
 * The offline zone's frame reads against the basemap shown, like the names on the map:
 * light green on a dark casing on « Nuit » and the aerial photos (maquette 10).
 */
export function offlineZoneInk(styleId: MapStyleId): OfflineZoneInk {
	return DARK_BASEMAPS.has(styleId) ? ON_DARK_BASEMAP : ON_LIGHT_BASEMAP
}
