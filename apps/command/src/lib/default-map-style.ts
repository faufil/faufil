import { defaultBasemapId } from '@faufil/domain'

import type { MapStyleId } from './map-styles'
import { MAP_STYLE_URL } from './runtime-config'

// "Sobre" (positron) by default: a public basemap with colored roads
// and dense commercial POI labels competes visually with what Faufil draws on top.
// Except on an instance that serves its own style (MAP_STYLE_URL): it
// opens on « Rues », the only basemap it serves, so a box without internet does not open
// on a blank map and a connected one does not reach a third party. Only used when
// nothing is stored (loadMapStyleId): a choice made by hand stays.
export function defaultMapStyleId(instanceStyleUrl: string | undefined): MapStyleId {
	return defaultBasemapId(instanceStyleUrl !== undefined)
}

export const HAS_INSTANCE_STYLE = MAP_STYLE_URL !== undefined
