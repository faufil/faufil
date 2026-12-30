import { defaultBasemapId } from '@faufil/domain'

import type { ColorScheme } from '../theme/tokens'
import { DEFAULT_STREETS_STYLE_URL, type MapStyleId } from './map-styles'

// The profile serves its own style when its `mapStyleUrl` is not the public
// one: « Boîtier local » and « Mon serveur » on an instance with FAUFIL_MAP_STYLE_URL.
export function hasInstanceStyle(mapStyleUrl: string): boolean {
	return mapStyleUrl !== DEFAULT_STREETS_STYLE_URL
}

// "Sobre" (positron) by default: a busy basemap competes with what Faufil draws.
// « Nuit » (dark) in the dark theme. « Rues » in both on a profile that serves
// its own style, so a box without internet does not open on a blank map. Only used when
// nothing is stored: a choice made by hand stays, whatever the server or theme.
export function defaultMapStyleId(mapStyleUrl: string, scheme: ColorScheme): MapStyleId {
	const basemap = defaultBasemapId(hasInstanceStyle(mapStyleUrl))
	return basemap === 'positron' && scheme === 'dark' ? 'dark' : basemap
}
