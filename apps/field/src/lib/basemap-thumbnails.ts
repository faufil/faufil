import { buildBasemapOptions } from '@faufil/domain'
import type { ImageSourcePropType } from 'react-native'

import type { MapStyleId } from './map-styles'

// The eight basemaps of the « Affichage de la carte » sheet, in display order,
// each with a thumbnail bundled in the app so it shows without network.
// Satellite, Topo and Humanitaire are real tiles of those sources over Lyon.
export const BASEMAP_OPTIONS = buildBasemapOptions('field.map')

const THUMBNAILS: Record<MapStyleId, ImageSourcePropType> = {
	streets: require('../../assets/basemaps/streets.jpg'),
	positron: require('../../assets/basemaps/positron.jpg'),
	dark: require('../../assets/basemaps/dark.jpg'),
	satellite: require('../../assets/basemaps/satellite.jpg'),
	topo: require('../../assets/basemaps/topo.jpg'),
	'ign-plan': require('../../assets/basemaps/ign-plan.jpg'),
	'ign-ortho': require('../../assets/basemaps/ign-ortho.jpg'),
	hot: require('../../assets/basemaps/hot.jpg'),
}

export function basemapThumbnail(styleId: MapStyleId): ImageSourcePropType {
	return THUMBNAILS[styleId]
}

export function basemapLabelKey(styleId: MapStyleId): string {
	return BASEMAP_OPTIONS.find((option) => option.id === styleId)?.labelKey ?? ''
}
